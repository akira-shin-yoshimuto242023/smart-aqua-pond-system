# ai-worker/ai_worker.py
import os
import sys
import cv2
from ultralytics import YOLO
import mysql.connector
import time
from datetime import datetime
from dotenv import load_dotenv

# A cp1252 console cannot encode the emoji in the log lines below; without this an alert kills the worker.
sys.stdout.reconfigure(errors="replace")

HERE = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(HERE, ".env"))

# --- 1. CONNECT TO MYSQL ---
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

# --- 2. LOAD YOLO MODEL ---
# Load from this folder so a best.pt sitting elsewhere is never picked up by accident.
model = YOLO(os.path.join(HERE, "best.pt"))

# Trained classes: Betta, GoldFish, Human_Hand, Empty_Acquarium
FISH_SPECIES = {"Betta": "Betta", "GoldFish": "Goldfish"}
EVENT_ALERTS = {
    "Human_Hand": ("Handling", "Non-fish", "Hand detected in the pond"),
    "Empty_Acquarium": ("Empty tank", "Non-fish", "Camera sees an empty tank"),
}


SNAPSHOT_DIR = os.path.join(HERE, "..", "backend", "uploads", "ai-snapshots")


def save_snapshot(frame, alert_type):
    """Write the annotated frame where app.js serves it as /ai-snapshots/<file>."""
    os.makedirs(SNAPSHOT_DIR, exist_ok=True)
    slug = alert_type.lower().replace(" ", "-")
    name = f"{datetime.now():%Y%m%d_%H%M%S}_{slug}.jpg"
    cv2.imwrite(os.path.join(SNAPSHOT_DIR, name), frame)
    return f"/ai-snapshots/{name}"


def insert_alert(alert_type, species, probable_cause, image_path):
    sql = """INSERT INTO ai_alerts 
             (alert_type, species, image_path, probable_cause) 
             VALUES (%s, %s, %s, %s)"""
    try:
        cursor.execute(sql, (alert_type, species, image_path, probable_cause))
        db.commit()
        print(f"✅ {alert_type} Alert saved to ai_alerts table!")
        return True
    except Exception as e:
        print("DB Error:", e)
        return False

# --- 3. START CAMERA ---
# CAMERA_SOURCE is the pond camera's MJPEG URL, or a webcam index like 0.
CAMERA_SOURCE = os.environ.get("CAMERA_SOURCE", "0")


def open_camera():
    capture = cv2.VideoCapture(int(CAMERA_SOURCE) if CAMERA_SOURCE.isdigit() else CAMERA_SOURCE)
    capture.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    capture.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    return capture


cap = open_camera()

if not cap.isOpened():
    print(f"Camera source not reachable yet: {CAMERA_SOURCE}")
    print("Retrying every 2 seconds. Press Ctrl+C to stop.")
print(f"Camera source: {CAMERA_SOURCE}")

prev_frame = None
stress_timer = 0
event_timers = {name: 0 for name in EVENT_ALERTS}
alert_cooldown = 0  # Prevent spamming the database

while True:
    ret, frame = cap.read()
    if not ret:
        # A Wi-Fi camera loses frames; reopen the stream instead of ending the worker.
        cap.release()
        print("Camera frame lost, reconnecting...")
        time.sleep(2)
        cap = open_camera()
        prev_frame = None
        continue

    # Run YOLO
    results = model(frame, imgsz=640, conf=0.6, verbose=False)
    annotated_frame = results[0].plot()
    detected = [results[0].names[int(c)] for c in results[0].boxes.cls]
    species_seen = next((FISH_SPECIES[name] for name in detected if name in FISH_SPECIES), "Unknown")

    # OpenCV Stress Logic
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (21, 21), 0)

    if prev_frame is not None:
        delta = cv2.absdiff(prev_frame, gray)
        thresh = cv2.threshold(delta, 25, 255, cv2.THRESH_BINARY)[1]
        movement_score = thresh.sum() / 255 

        if movement_score < 500:
            stress_timer += 1
            if stress_timer > 30:
                cv2.putText(annotated_frame, "STRESS: LETHARGIC", (10, 50), 
                            cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 255), 2)
                
                # Insert into your EXACT ai_alerts table
                if stress_timer == 31 and alert_cooldown == 0:
                    if insert_alert("Stress", species_seen, "Low movement detected", save_snapshot(annotated_frame, "Stress")):
                        alert_cooldown = 300 # Wait 300 frames before alerting again
        else:
            stress_timer = 0

    # Non-fish detections use the same cooldown so the table is not flooded.
    for class_name, (alert_type, species, probable_cause) in EVENT_ALERTS.items():
        event_timers[class_name] = event_timers[class_name] + 1 if class_name in detected else 0
        if event_timers[class_name] == 30 and alert_cooldown == 0:
            if insert_alert(alert_type, species, probable_cause, save_snapshot(annotated_frame, alert_type)):
                alert_cooldown = 300

    if alert_cooldown > 0:
        alert_cooldown -= 1

    prev_frame = gray

    cv2.imshow("AI Worker", annotated_frame)
    if cv2.waitKey(1) == ord('q'): break

cap.release()
cv2.destroyAllWindows()