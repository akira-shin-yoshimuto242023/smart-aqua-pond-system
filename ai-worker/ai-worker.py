# ai-worker/ai_worker.py
import os
import sys
import cv2
import numpy as np
from ultralytics import YOLO
import mysql.connector
import socket
import time
from datetime import datetime
from dotenv import load_dotenv

from camera_source import better_camera, open_camera
from live_stream import start_stream_server

# A cp1252 console cannot encode the emoji in the log lines below; without this an alert kills the worker.
sys.stdout.reconfigure(errors="replace", line_buffering=True)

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

# Fish held in the top band of the frame are gasping at the surface; fish held in
# the bottom band are resting on the substrate. Both are stress signs.
SURFACE_ZONE = 0.2
BOTTOM_ZONE = 0.8

# A stress sign must hold for this many frames before it is a real sign.
STRESS_FRAMES = int(os.environ.get("STRESS_FRAMES", "30"))
# Changed pixels between two frames below this number mean the pond looks still.
MOVEMENT_THRESHOLD = float(os.environ.get("MOVEMENT_THRESHOLD", "500"))
# Frames to wait after an alert, so the table is not flooded.
ALERT_COOLDOWN = int(os.environ.get("ALERT_COOLDOWN", "300"))

STRESS_RED = (0, 0, 255)
STRESS_GREEN = (0, 220, 0)
STRESS_WHITE = (255, 255, 255)
STRESS_GREY = (190, 190, 190)

# The stress types this worker can find, with the key that turns each one on.
STRESS_TYPES = (
    ("gasping", "LOW OXYGEN - GASPING"),
    ("resting", "LOW ENERGY - LYING ON BOTTOM"),
    ("lethargic", "LOW ACTIVITY - BARELY MOVING"),
)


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

def draw_stress_banner(frame, lethargic, gasping, resting, movement_score, stalled=False):
    """Put the pond status and the stress type on the frame for the live view.

    The first line says if the fish are normal or stressed. The next lines name
    the stress type in words, so the operator knows what to check.
    """
    height, width = frame.shape[:2]

    # Each sign points to a different cause, so the operator gets a clear type.
    types = []
    if gasping:
        types.append("LOW OXYGEN - FISH GASP AT THE SURFACE")
    if resting:
        types.append("LOW ENERGY - FISH LIE ON THE BOTTOM")
    if lethargic:
        types.append("LOW ACTIVITY - FISH BARELY MOVE")

    lines = []
    if types:
        lines.append(("FISH STRESS: YES", STRESS_RED, 0.7, 2))
        for stress_type in types:
            lines.append((f"TYPE: {stress_type}", STRESS_RED, 0.5, 1))
    else:
        lines.append(("FISH STRESS: NO - NORMAL", STRESS_GREEN, 0.7, 2))
    if stalled:
        lines.append(("CAMERA FRAME REPEATED - NOT A STRESS SIGN", STRESS_WHITE, 0.45, 1))
    else:
        shown = "-" if movement_score is None else str(int(movement_score))
        lines.append((f"MOVEMENT: {shown} PX - STRESS BELOW {int(MOVEMENT_THRESHOLD)}", STRESS_WHITE, 0.45, 1))

    # Taller rows for the big status line, shorter rows for the detail lines.
    rows = [max(20, int(scale * 46)) for _text, _color, scale, _thickness in lines]
    bar_height = sum(rows) + 12
    top = max(0, height - bar_height)
    shade = frame.copy()
    cv2.rectangle(shade, (0, top), (width, height), (0, 0, 0), -1)
    cv2.addWeighted(shade, 0.6, frame, 0.4, 0, frame)

    y = top + 6
    for (line, color, scale, thickness), row in zip(lines, rows):
        y += row - 4
        cv2.putText(frame, line, (8, y), cv2.FONT_HERSHEY_SIMPLEX, scale, color, thickness, cv2.LINE_AA)


def draw_stress_legend(frame, gasping, resting, lethargic):
    """List the stress types this worker can find, in the top left corner.

    The type that is active now is red. The other types are grey.
    """
    active = {"gasping": gasping, "resting": resting, "lethargic": lethargic}
    rows = [("STRESS TYPES DETECTED", STRESS_WHITE)]
    for key, label in STRESS_TYPES:
        rows.append((label, STRESS_RED if active[key] else STRESS_GREY))

    scale = 0.45
    row_height = 18
    pad = 6
    width = frame.shape[1]
    widths = [cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, scale, 1)[0][0] for label, _color in rows]
    box_width = max(widths) + pad * 2
    box_height = row_height * len(rows) + pad
    # Right corner: the model writes its class names at the left of the box.
    left = max(0, width - box_width - 4)

    shade = frame.copy()
    cv2.rectangle(shade, (left, 4), (width - 4, 4 + box_height), (0, 0, 0), -1)
    cv2.addWeighted(shade, 0.7, frame, 0.3, 0, frame)

    y = 4 + pad + 12
    for label, color in rows:
        cv2.putText(frame, label, (left + pad, y), cv2.FONT_HERSHEY_SIMPLEX, scale, color, 1, cv2.LINE_AA)
        y += row_height


# --- 3. START CAMERA ---
# CAMERA_SOURCE is the pond camera's MJPEG URL, a video file, or a webcam index.
# A webcam index is a hint: the attached cameras are ranked, so a USB webcam
# wins over the camera built into the laptop.
CAMERA_SOURCE = os.environ.get("CAMERA_SOURCE", "0")
# A preview window needs a desktop session. Keep 0 to run the worker headless.
SHOW_WINDOW = os.environ.get("SHOW_WINDOW", "0") == "1"
# How often to look for a better camera while the worker runs.
CAMERA_CHECK_SECONDS = 10


cap, camera_label = open_camera(CAMERA_SOURCE)


# --- 3b. LIVE VIEW ---
# The worker holds the camera, so it also serves the frames it draws on. The
# dashboard shows that stream, and the browser needs no camera permission.
STREAM_PORT = os.environ.get("STREAM_PORT", "8090")
try:
    frames, stream_server = start_stream_server(STREAM_PORT)
    try:
        stream_host = socket.gethostbyname(socket.gethostname())
    except OSError:
        stream_host = "localhost"
    print(f"Live stream ready: http://{stream_host}:{STREAM_PORT}/stream")
except OSError as error:
    frames = None
    print(f"Live stream not started on port {STREAM_PORT}: {error}")

if cap is None:
    print(f"No camera opened yet. Looking for an attached camera every 2 seconds.")
else:
    print(f"Camera in use: {camera_label}")

prev_frame = None
prev_raw = None
was_stalled = False
stress_timer = 0
gasping_timer = 0
resting_timer = 0
# One alert for each episode of a stress sign.
lethargic_alerted = False
gasping_alerted = False
resting_alerted = False
event_timers = {name: 0 for name in EVENT_ALERTS}
alert_cooldown = 0  # Prevent spamming the database

last_camera_check = time.time()

while True:
    if cap is None:
        time.sleep(2)
        cap, camera_label = open_camera(CAMERA_SOURCE)
        if cap is not None:
            print(f"Camera in use: {camera_label}")
        continue

    # A USB webcam plugged in while the worker runs replaces the built-in one.
    if time.time() - last_camera_check > CAMERA_CHECK_SECONDS:
        last_camera_check = time.time()
        better_cap, better_label = better_camera(camera_label)
        if better_cap is not None:
            cap.release()
            cap, camera_label = better_cap, better_label
            prev_frame = None
            print(f"Camera switched to: {camera_label}")

    ret, frame = cap.read()
    if not ret:
        # The camera was unplugged or lost frames; look for a camera again.
        cap.release()
        cap = None
        prev_frame = None
        print("Camera frame lost, looking for a camera...")
        continue

    # A camera that repeats the same picture is stalled. A still pond always
    # has some sensor noise, so only a fault gives two frames that match.
    stalled = prev_raw is not None and np.array_equal(frame, prev_raw)
    if stalled != was_stalled:
        print(
            "Camera is repeating the same frame; the movement check is paused."
            if stalled
            else "Camera sends new frames again."
        )
        was_stalled = stalled

    # Run YOLO
    results = model(frame, imgsz=640, conf=0.6, verbose=False)
    annotated_frame = results[0].plot()

    detected = [results[0].names[int(c)] for c in results[0].boxes.cls]
    species_seen = next((FISH_SPECIES[name] for name in detected if name in FISH_SPECIES), "Unknown")

    # --- 4. STRESS SIGNS ---
    # Low movement between two frames is the first sign of stress.
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (21, 21), 0)
    movement_score = None

    if prev_frame is not None and not stalled:
        delta = cv2.absdiff(prev_frame, gray)
        thresh = cv2.threshold(delta, 25, 255, cv2.THRESH_BINARY)[1]
        movement_score = thresh.sum() / 255

        if movement_score < MOVEMENT_THRESHOLD:
            stress_timer += 1
        else:
            stress_timer = 0
            lethargic_alerted = False

    # Where the fish sit in the frame is the second sign: held at the surface
    # usually means low oxygen, held on the bottom usually means lethargy.
    fish_centers = [
        (float(box[1]) + float(box[3])) / 2
        for box, cls in zip(results[0].boxes.xyxy, results[0].boxes.cls)
        if results[0].names[int(cls)] in FISH_SPECIES
    ]
    frame_height = frame.shape[0]
    gasping = any(center < frame_height * SURFACE_ZONE for center in fish_centers)
    resting = any(center > frame_height * BOTTOM_ZONE for center in fish_centers)

    gasping_timer = gasping_timer + 1 if gasping else 0
    resting_timer = resting_timer + 1 if resting else 0
    if not gasping:
        gasping_alerted = False
    if not resting:
        resting_alerted = False

    lethargic = stress_timer > STRESS_FRAMES
    gasping_now = gasping_timer > STRESS_FRAMES
    resting_now = resting_timer > STRESS_FRAMES

    if fish_centers:
        for zone in (SURFACE_ZONE, BOTTOM_ZONE):
            y = int(frame_height * zone)
            cv2.line(annotated_frame, (0, y), (frame.shape[1], y), (255, 0, 0), 1)

    # Draw the signs before the frame goes to the live view, so the operator
    # always sees them and a snapshot holds the same picture.
    draw_stress_banner(annotated_frame, lethargic, gasping_now, resting_now, movement_score, stalled)
    draw_stress_legend(annotated_frame, gasping_now, resting_now, lethargic)

    # One alert for each episode; the cooldown keeps the table quiet.
    if lethargic and not lethargic_alerted and alert_cooldown == 0:
        if insert_alert("Stress", species_seen, "Low movement detected", save_snapshot(annotated_frame, "Stress")):
            lethargic_alerted = True
            alert_cooldown = ALERT_COOLDOWN
    if gasping_now and not gasping_alerted and alert_cooldown == 0:
        if insert_alert("Stress", species_seen, "Fish gasping at the surface, possible low oxygen", save_snapshot(annotated_frame, "Stress")):
            gasping_alerted = True
            alert_cooldown = ALERT_COOLDOWN
    if resting_now and not resting_alerted and alert_cooldown == 0:
        if insert_alert("Stress", species_seen, "Fish held on the bottom, possible lethargy", save_snapshot(annotated_frame, "Stress")):
            resting_alerted = True
            alert_cooldown = ALERT_COOLDOWN

    # Non-fish detections use the same cooldown so the table is not flooded.
    for class_name, (alert_type, species, probable_cause) in EVENT_ALERTS.items():
        event_timers[class_name] = event_timers[class_name] + 1 if class_name in detected else 0
        if event_timers[class_name] == 30 and alert_cooldown == 0:
            if insert_alert(alert_type, species, probable_cause, save_snapshot(annotated_frame, alert_type)):
                alert_cooldown = 300

    if alert_cooldown > 0:
        alert_cooldown -= 1

    # Publish the finished frame after every label is drawn, so the live view
    # shows the YOLO boxes, the stress label and the zone lines together.
    if frames is not None:
        encoded, buffer = cv2.imencode(".jpg", annotated_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 70])
        if encoded:
            frames.set(buffer.tobytes())

    prev_frame = gray
    prev_raw = frame.copy()

    if SHOW_WINDOW:
        cv2.imshow("AI Worker", annotated_frame)
        if cv2.waitKey(1) == ord('q'):
            break

cap.release()
if SHOW_WINDOW:
    cv2.destroyAllWindows()