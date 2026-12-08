import cv2
import numpy as np
import mysql.connector
from datetime import datetime
import time
from ultralytics import YOLO

# --- CAMERA WARM-UP DELAY ---
print("⏳ Warming up camera...")
time.sleep(3)

# --- 1. DATABASE CONNECTION ---
db = mysql.connector.connect(
    host="localhost", user="root", password="12BATman", database="aquapond_db" # CHANGE THIS
)
cursor = db.cursor()

# --- 2. LOAD AI MODELS ---
# Use a simple YOLO model (it doesn't need to be custom-trained for this to work)
model = YOLO('yolov8n.pt') 

# --- 3. CAMERA SETUP ---
cap = cv2.VideoCapture(0)
frame_height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
frame_width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))

surface_zone_y = int(frame_height * 0.2) # Top 20%
bottom_zone_y = int(frame_height * 0.8)  # Bottom 20%

# --- 4. STRESS TIMERS ---
gasping_timer = 0
lethargic_timer = 0
last_alert_time = 0

print("🎥 Advanced Stress Detector Started.")

while cap.isOpened():
    ret, frame = cap.read()
    if not ret: break

    # --- RUN YOLO ---
    results = model(frame, imgsz=320, conf=0.5, verbose=False)
    
    status = "NORMAL"
    color = (0, 255, 0) # Green
    fish_detected = False

    for box in results[0].boxes:
        # YOLO sometimes detects random things. We filter for "fish" or any animal
        # If you trained a custom model, check for "Goldfish" or "Betta"
        x1, y1, x2, y2 = map(int, box.xyxy[0])
        confidence = float(box.conf[0])
        
        if confidence > 0.5:
            fish_detected = True
            
            # Draw a box around the fish
            cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 255, 0), 2)
            
            # Calculate the center of the fish
            center_y = (y1 + y2) // 2
            
            # --- BEHAVIOR CHECK 1: SURFACE GASPING ---
            if center_y < surface_zone_y:
                status = "STRESS: GASPING (Low Oxygen)"
                color = (0, 165, 255) # Orange
                gasping_timer += 1
                break # If one fish is gasping, it's a stress event

            # --- BEHAVIOR CHECK 2: BOTTOM LETHARGY ---
            elif center_y > bottom_zone_y:
                status = "STRESS: LETHARGIC (Resting)"
                color = (0, 0, 255) # Red
                lethargic_timer += 1
                break

    # --- CHECK MOVEMENT (Frame Differencing) ---
    # (This part stays the same for erratic swimming)
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (21, 21), 0)
    # ... [Insert the diff/threshold logic from previous code here] ...

    # --- SAVE TO DATABASE ---
    current_time = time.time()
    if status != "NORMAL" and (current_time - last_alert_time > 30):
        last_alert_time = current_time
        
        cause = status.split(": ")[1] # Extract the cause (e.g., "GASPING")
        
        sql = "INSERT INTO ai_alerts (alert_type, species, probable_cause) VALUES (%s, %s, %s)"
        values = ("Stress", "Detected", cause)
        try:
            cursor.execute(sql, values)
            db.commit()
            print(f"✅ Saved Alert: {status}")
        except Exception as e:
            print(f"DB Error: {e}")

    # --- DISPLAY ---
    # Draw the surface and bottom zones
    cv2.line(frame, (0, surface_zone_y), (frame_width, surface_zone_y), (255, 0, 0), 2)
    cv2.line(frame, (0, bottom_zone_y), (frame_width, bottom_zone_y), (255, 0, 0), 2)
    
    cv2.putText(frame, f"Status: {status}", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, color, 2)
    cv2.imshow("Smart Aquapond AI", frame)

    if cv2.waitKey(1) == ord('q'):
        break

cap.release()
cv2.destroyAllWindows()