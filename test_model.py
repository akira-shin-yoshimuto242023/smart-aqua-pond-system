try:
    from ultralytics import YOLO  # pyright: ignore[reportMissingImports]
except ModuleNotFoundError as exc:
    if exc.name != "ultralytics":
        raise
    raise SystemExit(
        "The 'ultralytics' package is required. Install it with "
        "'python -m pip install ultralytics' in the Python environment "
        "used to run this script."
    ) from exc
try:
    import cv2  # pyright: ignore[reportMissingImports]
except ModuleNotFoundError as exc:
    if exc.name != "cv2":
        raise
    raise SystemExit(
        "The 'opencv-python' package is required. Install it with "
        "'python -m pip install opencv-python' in the Python environment "
        "used to run this script."
    ) from exciu

model = YOLO('best.pt')
cap = cv2.VideoCapture(0)  # 0 = laptop webcam

if not cap.isOpened():
    print("Cannot open webcam")
    exit()

print("Press 'q' to quit")

frame_count = 0
last_results = None
while True:
    ret, frame = cap.read()
    frame_count += 1
    if frame_count % 3 == 0:
        results = model(frame, conf=0.5, imgsz=320)
        last_results = results[0].plot()
    if last_results is not None:
        cv2.imshow('Fish AI', last_results)

   
    if cv2.waitKey(1) & 0xFF == ord('q'):
        break

cap.release()
cv2.destroyAllWindows()