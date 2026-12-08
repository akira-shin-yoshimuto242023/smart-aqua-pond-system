# ai-worker/float-worker.py
# Reads the pond water level from the webcam by tracking a float, then stores it
# in sensor_readings.water_level. Needs ai-worker/float.pt trained on one class.
import os
import sys
import cv2
from ultralytics import YOLO
import mysql.connector
import time
from dotenv import load_dotenv

# A cp1252 console cannot encode the emoji in the log lines below; without this the worker dies.
sys.stdout.reconfigure(errors="replace")

HERE = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(HERE, ".env"))

MISSING = [name for name in ("DB_USER", "DB_PASSWORD", "DB_NAME") if not os.environ.get(name)]
if MISSING:
    raise SystemExit(
        f"Set {', '.join(MISSING)} in ai-worker/.env (copy ai-worker/.env.example and fill it in)."
    )

db = mysql.connector.connect(
    host=os.environ.get("DB_HOST", "localhost"),
    port=int(os.environ.get("DB_PORT", "3306")),
    user=os.environ["DB_USER"],
    password=os.environ["DB_PASSWORD"],
    database=os.environ["DB_NAME"],
)
cursor = db.cursor()

MODEL_PATH = os.path.join(HERE, os.environ.get("FLOAT_MODEL", "float.pt"))
if not os.path.exists(MODEL_PATH):
    raise SystemExit(
        f"Float model not found: {MODEL_PATH}\n"
        "Train one class (the float) in Roboflow, download the .pt, and save it there."
    )

model = YOLO(MODEL_PATH)
FLOAT_CLASS = os.environ.get("FLOAT_CLASS", "Float")

# Frame rows the float sits on when the pond is full and when it is empty.
# Measure them once from a saved frame, then the float height maps to a level.
FULL_PX = float(os.environ.get("LEVEL_FULL_PX", "120"))
EMPTY_PX = float(os.environ.get("LEVEL_EMPTY_PX", "420"))
LOW_LEVEL_PERCENT = float(os.environ.get("LOW_LEVEL_PERCENT", "20"))
READING_INTERVAL_SECONDS = float(os.environ.get("READING_INTERVAL_SECONDS", "30"))
CAMERA_SOURCE = os.environ.get("CAMERA_SOURCE", "0")


def open_camera():
    capture = cv2.VideoCapture(int(CAMERA_SOURCE) if CAMERA_SOURCE.isdigit() else CAMERA_SOURCE)
    capture.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    capture.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    return capture


def level_from_y(center_y):
    if EMPTY_PX == FULL_PX:
        return None
    percent = 100 * (EMPTY_PX - center_y) / (EMPTY_PX - FULL_PX)
    return max(0.0, min(100.0, percent))


def insert_level(level):
    status = "LOW WATER" if level < LOW_LEVEL_PERCENT else "NORMAL"
    try:
        cursor.execute(
            "INSERT INTO sensor_readings (water_level, status) VALUES (%s, %s)",
            (int(round(level)), status),
        )
        db.commit()
        print(f"✅ Water level {int(round(level))}% ({status}) saved to sensor_readings!")
        return True
    except Exception as e:
        print("DB Error:", e)
        return False


cap = open_camera()
if not cap.isOpened():
    print(f"Camera source not reachable yet: {CAMERA_SOURCE}")
    print("Retrying every 2 seconds. Press Ctrl+C to stop.")
print(f"Camera source: {CAMERA_SOURCE}")

samples = []
last_saved = time.time()

while True:
    ret, frame = cap.read()
    if not ret:
        # A Wi-Fi camera loses frames; reopen the stream instead of ending the worker.
        cap.release()
        print("Camera frame lost, reconnecting...")
        time.sleep(2)
        cap = open_camera()
        continue

    results = model(frame, imgsz=640, conf=0.5, verbose=False)
    boxes = results[0].boxes
    annotated_frame = results[0].plot()

    for box, cls in zip(boxes.xyxy, boxes.cls):
        if results[0].names[int(cls)] != FLOAT_CLASS:
            continue
        top, bottom = float(box[1]), float(box[3])
        level = level_from_y((top + bottom) / 2)
        if level is not None:
            samples.append(level)
            cv2.putText(annotated_frame, f"LEVEL: {level:.0f}%", (10, 50),
                        cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 2)

    if samples and time.time() - last_saved >= READING_INTERVAL_SECONDS:
        if insert_level(sum(samples) / len(samples)):
            samples.clear()
            last_saved = time.time()

    cv2.imshow("Float Worker", annotated_frame)
    if cv2.waitKey(1) == ord('q'):
        break

cap.release()
cv2.destroyAllWindows()
