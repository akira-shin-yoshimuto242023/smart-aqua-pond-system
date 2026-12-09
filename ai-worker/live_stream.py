# ai-worker/live_stream.py
"""Serve the worker's newest frame as an MJPEG stream.

The worker already holds the pond camera, so the browser never needs camera
permission: the dashboard only reads an image stream over HTTP. This works on a
phone, another laptop, or the computer that runs the worker.

Endpoints:
    GET /stream     multipart MJPEG, for <img src="...">
    GET /frame.jpg  one JPEG, handy for testing
"""

import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BOUNDARY = "smart-aqua-frame"
FRAME_INTERVAL_SECONDS = 1 / 15


class FrameStore:
    """Holds the newest JPEG so the camera loop and the HTTP threads share it."""

    def __init__(self):
        self._jpeg = None
        self._lock = threading.Lock()

    def set(self, jpeg):
        with self._lock:
            self._jpeg = jpeg

    def get(self):
        with self._lock:
            return self._jpeg


def _handler_for(frames):
    class Handler(BaseHTTPRequestHandler):
        # HTTP/1.0 closes each response, so the endless MJPEG body needs no
        # chunked framing.
        protocol_version = "HTTP/1.0"

        def log_message(self, fmt, *args):
            pass

        def do_GET(self):
            path = self.path.split("?")[0]
            if path in ("/stream", "/stream.mjpg"):
                self._send_stream()
            elif path in ("/frame.jpg", "/snapshot.jpg"):
                self._send_jpeg()
            else:
                self.send_response(404)
                self.send_header("Content-Length", "0")
                self.end_headers()

        def _send_jpeg(self):
            jpeg = frames.get()
            if jpeg is None:
                self.send_response(503)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(jpeg)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(jpeg)

        def _send_stream(self):
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=" + BOUNDARY)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            try:
                while True:
                    jpeg = frames.get()
                    if jpeg is not None:
                        header = (
                            "--" + BOUNDARY + "\r\n"
                            "Content-Type: image/jpeg\r\n"
                            "Content-Length: " + str(len(jpeg)) + "\r\n\r\n"
                        )
                        self.wfile.write(header.encode("ascii"))
                        self.wfile.write(jpeg)
                        self.wfile.write(b"\r\n")
                        self.wfile.flush()
                    time.sleep(FRAME_INTERVAL_SECONDS)
            except (BrokenPipeError, ConnectionResetError, OSError):
                return

    return Handler


def start_stream_server(port=8090, host="0.0.0.0"):
    """Start the stream server on a background thread and return its frame store."""
    frames = FrameStore()
    server = ThreadingHTTPServer((host, int(port)), _handler_for(frames))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True, name="live-stream").start()
    return frames, server
