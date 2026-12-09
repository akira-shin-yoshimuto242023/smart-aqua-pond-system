"""Choose the camera that is attached to this computer.

OpenCV opens one camera index and keeps it. This module lists what is
attached, opens the best camera, and can say when a better camera is
plugged in while the worker runs.
"""

import platform
import time

import cv2

WINDOWS = platform.system() == "Windows"

# A camera plugged in by cable ranks above the camera built into a laptop.
EXTERNAL_WORDS = ("usb", "external", "uvc")
WEB_WORDS = ("web",)
BUILT_IN_WORDS = ("integrat", "built-in", "builtin", "internal", "facetime", "hd camera")

MAX_INDEX = 5


def _rank(name):
    lowered = (name or "").lower()
    if any(word in lowered for word in EXTERNAL_WORDS):
        return 3
    if any(word in lowered for word in WEB_WORDS):
        return 2
    if any(word in lowered for word in BUILT_IN_WORDS):
        return 0
    return 1


def attached_camera_names():
    """Camera names in the order that index 0, 1, 2 ... uses. Empty if unknown."""
    if not WINDOWS:
        return []
    try:
        from pygrabber.dshow_graph import FilterGraph

        return [str(name) for name in FilterGraph().get_input_devices()]
    except Exception:
        return []


def _open_index(index):
    capture = cv2.VideoCapture(index, cv2.CAP_DSHOW if WINDOWS else cv2.CAP_ANY)
    if not capture.isOpened():
        capture.release()
        return None
    capture.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    capture.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
    # The first frames are often empty while the device wakes up.
    for _ in range(5):
        ok, frame = capture.read()
        if ok and frame is not None:
            return capture
        time.sleep(0.2)
    capture.release()
    return None


def _index_order(names, wanted=None):
    """Try the camera that ranks highest first, then the others by index.

    `wanted` is the index from CAMERA_SOURCE. It wins only between cameras of
    the same rank, so a USB webcam still wins over a built-in camera.
    """
    indexes = list(range(MAX_INDEX))
    if names:
        return sorted(
            indexes,
            key=lambda index: (
                -(_rank(names[index]) if index < len(names) else -1),
                0 if index == wanted else 1,
                index,
            ),
        )
    if wanted is not None:
        # Without a name list, try the configured index, then the higher numbers.
        return [wanted] + [index for index in reversed(indexes) if index != wanted]
    # Without a name list, the camera plugged in last usually has the higher number.
    return list(reversed(indexes))


def open_camera(source=None):
    """Return (capture, label) for the camera to use, or (None, label).

    `source` is the CAMERA_SOURCE setting. A path or URL is used as given. A
    number selects a camera index, but the attached cameras are ranked first,
    so an external camera wins over a built-in one.
    """
    text = "" if source is None else str(source).strip()

    if text and not text.isdigit():
        capture = cv2.VideoCapture(text)
        if capture.isOpened():
            return capture, text
        capture.release()
        return None, text

    names = attached_camera_names()
    wanted = int(text) if text.isdigit() else None

    order = _index_order(names, wanted)

    for index in order:
        capture = _open_index(index)
        if capture is None:
            continue
        label = names[index] if index < len(names) else f"camera {index}"
        return capture, label

    return None, "none"


def better_camera(current_label):
    """Return (capture, label) for a camera that ranks higher, or (None, None).

    Used while the worker runs, so a USB webcam that is plugged in replaces the
    camera built into the laptop.
    """
    names = attached_camera_names()
    if not names:
        return None, None

    current_rank = _rank(current_label)
    for index, name in enumerate(names):
        if name == current_label and index < MAX_INDEX:
            continue
        if _rank(name) <= current_rank:
            continue
        capture = _open_index(index)
        if capture is not None:
            return capture, name
    return None, None
