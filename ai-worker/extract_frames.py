import cv2
import os

# CHANGE THESE FOR EACH VIDEO
video_path = r"C:\Users\admin\OneDrive\Pictures\Camera Roll\WIN_20261208_17_04_05_Pro.mp4"
output_folder = 'dataset/Empty_tank'  # Change this to your desired output folder

if not os.path.exists(output_folder):
    os.makedirs(output_folder)

cap = cv2.VideoCapture(video_path)
count = 0
saved = 0

while cap.isOpened():
    ret, frame = cap.read()
    if not ret: break
    
    # Save every 15th frame (gives you a good spread of images)
    if count % 15 == 0:
        # Optional: Add a blur check here to skip blurry frames
        filename = f"{output_folder}/img_{saved}.jpg"
        cv2.imwrite(filename, frame)
        saved += 1
    count += 1

cap.release()
print(f"Saved {saved} images for {output_folder}")