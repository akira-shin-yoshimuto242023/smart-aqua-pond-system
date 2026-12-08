# ai-worker/ai_worker.py
import cv2
from ultralytics import YOLO
import mysql.connector
import time
from datetime import datetime

# --- 1. CONNECT TO MYSQL ---
db = mysql.connector.connect(
    host="localhost",
    user="root",          # Change if different
    password="12BATman",  # CHANGE THIS
    database="aquapond_db"     # From your SQL script
)
cursor = db.cursor()

# --- 2. LOAD YOLO MODEL ---
model = YOLO('best.pt')

# --- 3. START CAMERA ---
cap = cv2.VideoCapture(0)
cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)

prev_frame = None
stress_timer = 0
alert_cooldown = 0  # Prevent spamming the database

while True:
    ret, frame = cap.read()
    if not ret: break

    # Run YOLO
    results = model(frame, imgsz=320, conf=0.6, verbose=False)
    annotated_frame = results[0].plot()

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
                    sql = """INSERT INTO ai_alerts 
                             (alert_type, species, image_path, probable_cause) 
                             VALUES (%s, %s, %s, %s)"""
                    values = ("Stress", "Unknown", "/snapshots/lethargic.jpg", "Low movement detected")
                    try:
                        cursor.execute(sql, values)
                        db.commit()
                        print("✅ Stress Alert saved to ai_alerts table!")
                        alert_cooldown = 300 # Wait 300 frames before alerting again
                    except Exception as e:
                        print("DB Error:", e)
        else:
            stress_timer = 0

    if alert_cooldown > 0:
        alert_cooldown -= 1

    prev_frame = gray

    cv2.imshow("AI Worker", annotated_frame)
    if cv2.waitKey(1) == ord('q'): break

cap.release()
cv2.destroyAllWindows()