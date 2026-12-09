"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import IconNote from "./IconNote";
import { apiRequest } from "../services/api";

const DEVICE_ID_KEY = "smart-aqua-camera-device-id";
const SOURCE_KEY = "smart-aqua-camera-source";

function savedDeviceId() {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(DEVICE_ID_KEY) || "";
}

// The operator can show the pond camera or the computer camera. The last
// choice is kept, so the page opens the same view again next time.
function savedSource() {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(SOURCE_KEY);
  return value === "stream" || value === "webcam" ? value : null;
}

// A USB camera usually says so in its label; a built-in camera says
// integrated, internal, or HD camera. The label is only readable after the
// browser has camera permission, so this runs after the first stream starts.
function cameraRank(device) {
  const label = (device.label || "").toLowerCase();
  if (/usb|external|uvc/.test(label)) return 3;
  if (/webcam|web camera/.test(label)) return 2;
  if (/integrat|built-?in|internal|facetime|hd camera/.test(label)) return 0;
  return 1;
}

// Keeps the saved camera unless an attached camera ranks higher.
function pickPreferredCamera(devices, savedId = "") {
  if (!devices.length) return "";
  const bestRank = Math.max(...devices.map(cameraRank));
  const saved = devices.find((device) => device.deviceId === savedId);
  if (saved && cameraRank(saved) >= bestRank) return saved.deviceId;
  const preferred = devices.find((device) => cameraRank(device) === bestRank);
  return preferred?.deviceId || "";
}

export default function LiveCamera({ title = "Live Footage" }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [camera, setCamera] = useState(null);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState("");
  const [streamFailed, setStreamFailed] = useState(false);
  const [streamAttempt, setStreamAttempt] = useState(0);
  const [source, setSource] = useState("webcam");
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState("");

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  const startCamera = useCallback(async (nextId) => {
    setMessage("");
    setStreamFailed(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage("Camera access needs a localhost or HTTPS address.");
      return;
    }

    setStarting(true);
    stopCamera();

    try {
      // A pending permission prompt can leave the panel on "Starting" forever,
      // so stop waiting after 15 seconds and show the retry message.
      const stream = await Promise.race([
        navigator.mediaDevices.getUserMedia({
          video: {
            ...(nextId ? { deviceId: { exact: nextId } } : {}),
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        }),
        new Promise((resolve, reject) => {
          window.setTimeout(() => {
            const timeout = new Error("The camera did not start in time.");
            timeout.name = "TimeoutError";
            reject(timeout);
          }, 15000);
        }),
      ]);
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setActive(true);

      // Labels are only readable once the browser has granted camera access.
      const listed = (await navigator.mediaDevices.enumerateDevices()).filter(
        (device) => device.kind === "videoinput"
      );
      setDevices(listed);

      const chosen = stream.getVideoTracks()[0]?.getSettings?.().deviceId || nextId || "";
      if (chosen) {
        setDeviceId(chosen);
        window.localStorage.setItem(DEVICE_ID_KEY, chosen);
      }
      return chosen;
    } catch (err) {
      if (err.name === "NotAllowedError") {
        setMessage("Camera permission was denied. Allow camera access in the browser, then try again.");
      } else if (err.name === "TimeoutError") {
        setMessage("The camera did not start. Allow the camera permission and check that the USB webcam is connected.");
      } else if (err.name === "NotFoundError") {
        setMessage("No camera was found. Connect the USB webcam, then try again.");
      } else if (err.name === "OverconstrainedError") {
        // The saved camera is unplugged, so use the camera that is attached now.
        window.localStorage.removeItem(DEVICE_ID_KEY);
        setDeviceId("");
        setDevices(
          (await navigator.mediaDevices.enumerateDevices()).filter(
            (device) => device.kind === "videoinput"
          )
        );
        setMessage("The saved camera is not connected, so the camera in this computer is used instead.");
        if (nextId) {
          // Retry after this call settles, so the retry owns the "starting" state.
          window.setTimeout(() => startCamera(""), 0);
        }
      } else {
        setMessage(`Could not start the camera (${err.name}).`);
      }
      return "";
    } finally {
      setStarting(false);
    }
  }, [stopCamera]);

  const selectDevice = (id) => {
    setDeviceId(id);
    window.localStorage.setItem(DEVICE_ID_KEY, id);
    startCamera(id);
  };

  // Opens the best camera in one step. Once the browser grants camera access it
  // names the cameras, so the USB webcam opens directly. Without that list, one
  // camera opens first to get the permission, then the USB webcam replaces it.
  // When no USB webcam is attached, the camera in the computer is used.
  const startPreferredCamera = useCallback(async () => {
    const media = typeof navigator !== "undefined" ? navigator.mediaDevices : null;
    if (!media?.getUserMedia) {
      setMessage("Camera access needs a localhost or HTTPS address.");
      return "";
    }

    const saved = savedDeviceId();
    const listed = (await media.enumerateDevices()).filter(
      (device) => device.kind === "videoinput"
    );

    if (listed.some((device) => device.label)) {
      const preferred = pickPreferredCamera(listed, saved);
      setDevices(listed);
      setDeviceId(preferred);
      return startCamera(preferred);
    }

    const opened = await startCamera(saved);
    if (!opened) return opened;

    const afterGrant = (await media.enumerateDevices()).filter(
      (device) => device.kind === "videoinput"
    );
    setDevices(afterGrant);
    const preferred = pickPreferredCamera(afterGrant, saved);
    if (preferred && preferred !== opened) {
      setDeviceId(preferred);
      window.localStorage.setItem(DEVICE_ID_KEY, preferred);
      return startCamera(preferred);
    }
    return opened;
  }, [startCamera]);

  useEffect(() => {
    let cancelled = false;

    apiRequest("/camera")
      .then((data) => {
        if (cancelled) return;
        setCamera(data.camera);
        const saved = savedSource();
        if (!data.camera?.reachable) {
          // No pond camera answers, so the camera in this computer is used.
          setSource("webcam");
          startPreferredCamera();
        } else if (saved === "webcam") {
          setSource("webcam");
          startPreferredCamera();
        } else {
          setSource("stream");
        }
      })
      .catch((err) => {
        if (cancelled) return;
        // The camera settings did not load, so try the computer camera anyway.
        setMessage(err.message);
        startPreferredCamera();
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [startPreferredCamera]);

  const usingStream = source === "stream" && Boolean(camera?.streamUrl);
  const activeLabel = devices.find((device) => device.deviceId === deviceId)?.label;

  // Free switch between the pond camera and the camera in this computer.
  const changeSource = (next) => {
    if (next === source) return;
    setSource(next);
    window.localStorage.setItem(SOURCE_KEY, next);
    setMessage("");
    if (next === "stream") {
      stopCamera();
      setStreamFailed(false);
      setStreamAttempt((value) => value + 1);
    } else {
      startPreferredCamera();
    }
  };

  // A camera plugged in or removed while this page is open is picked up here.
  useEffect(() => {
    const media = typeof navigator !== "undefined" ? navigator.mediaDevices : null;
    if (usingStream || !media?.addEventListener) return undefined;

    const handleDeviceChange = async () => {
      const listed = (await media.enumerateDevices()).filter(
        (device) => device.kind === "videoinput"
      );
      setDevices(listed);
      if (!listed.length) return;
      const preferred = pickPreferredCamera(listed, savedDeviceId());
      if (preferred && preferred !== deviceId) {
        setDeviceId(preferred);
        window.localStorage.setItem(DEVICE_ID_KEY, preferred);
        startCamera(preferred);
      }
    };

    media.addEventListener("devicechange", handleDeviceChange);
    return () => media.removeEventListener("devicechange", handleDeviceChange);
  }, [usingStream, deviceId, startCamera]);

  // The stream can start before the <video> element is mounted, so attach it
  // again when the webcam view replaces the stream view.
  useEffect(() => {
    if (usingStream) return;
    const video = videoRef.current;
    if (video && streamRef.current && !video.srcObject) {
      video.srcObject = streamRef.current;
      setActive(true);
    }
  }, [usingStream]);

  // MJPEG devices drop connections often; retry without asking the operator to click.
  useEffect(() => {
    if (!usingStream || !streamFailed) return undefined;
    const retry = window.setTimeout(() => setStreamAttempt((value) => value + 1), 8000);
    return () => window.clearTimeout(retry);
  }, [usingStream, streamFailed, streamAttempt]);

  return (
    <section className="h-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <Icon name="camera" size={19} />
          </span>
          <div>
            <h2 className="font-bold text-slate-900">{title}</h2>
            <p className="mt-1 text-xs text-slate-500">Watch the pond and observe fish behavior.</p>
          </div>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          {Boolean(camera?.streamUrl) && (
            <div
              className="flex min-h-11 items-center rounded-lg border border-slate-300 p-0.5"
              role="group"
              aria-label="Live feed source"
            >
              <button
                type="button"
                onClick={() => changeSource("stream")}
                aria-pressed={usingStream}
                className={`min-h-10 flex-1 rounded-md px-3 text-xs font-semibold ${usingStream ? "bg-teal-700 text-white" : "text-slate-700 hover:bg-slate-50"}`}
              >
                Pond camera
              </button>
              <button
                type="button"
                onClick={() => changeSource("webcam")}
                aria-pressed={!usingStream}
                className={`min-h-10 flex-1 rounded-md px-3 text-xs font-semibold ${!usingStream ? "bg-teal-700 text-white" : "text-slate-700 hover:bg-slate-50"}`}
              >
                This computer
              </button>
            </div>
          )}

          {usingStream && (
            <button
              type="button"
              onClick={() => {
                setStreamFailed(false);
                setStreamAttempt((value) => value + 1);
              }}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Icon name="refresh" size={14} /> Reload
            </button>
          )}
        </div>

        {!usingStream && devices.length > 1 && (
          <label className="flex w-full shrink-0 items-center gap-2 text-xs font-semibold text-slate-500 sm:w-auto">
            Camera
            <select
              value={deviceId}
              onChange={(event) => selectDevice(event.target.value)}
              className="min-h-11 w-full max-w-[16rem] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 sm:w-auto"
            >
              {devices.map((device, index) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || `Camera ${index + 1}`}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {usingStream ? (
        <>
          <div className="relative overflow-hidden rounded-lg bg-[#101820]">
            <img
              key={`${camera.streamUrl}-${streamAttempt}`}
              src={camera.streamUrl}
              alt="Live pond camera"
              onLoad={() => setStreamFailed(false)}
              onError={() => setStreamFailed(true)}
              className="aspect-video w-full object-cover"
            />
            {streamFailed && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/70 p-6 text-center text-sm text-white">
                <Icon name="warning" size={30} className="text-amber-300" />
                <p>
                  The pond camera at {camera.streamUrl} did not answer. Check that the AI worker runs and
                  that port 8090 is open, or use the camera in this computer.
                </p>
                <button
                  type="button"
                  onClick={() => changeSource("webcam")}
                  className="min-h-11 rounded-lg border border-white/40 px-4 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Use this computer's camera
                </button>
              </div>
            )}
          </div>
          <IconNote type={streamFailed ? "warning" : "info"} className="mt-3 text-xs">
            {streamFailed
              ? "Stream error. Retrying automatically; use Reload after checking the camera connection."
              : `Streaming from the pond camera at ${camera.streamUrl}. Use the switch above to show the camera in this computer.`}
          </IconNote>
        </>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-lg bg-[#101820]">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="aspect-video w-full object-cover"
            />

            {!active && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-300">
                <Icon name="camera" size={48} className="text-teal-300" strokeWidth={1.5} />
                <p className="mt-3 text-sm font-semibold text-white">
                  {message ? "Camera unavailable" : starting ? "Starting pond camera" : "Waiting for camera access"}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  {message
                    ? "Use Try again below to request access again."
                    : "Approve the browser prompt and the pond camera starts on its own."}
                </p>
              </div>
            )}
          </div>

          {camera?.streamUrl && camera.reachable === false && (
            <IconNote type="warning" className="mt-3 text-xs">
              {`The pond camera at ${camera.streamUrl} did not answer, so the camera in this computer is used. Start the AI worker on the pond device to use the pond camera.`}
            </IconNote>
          )}

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <IconNote type={message ? "warning" : "info"} className="flex-1 text-xs">
              {active
                ? `Showing ${activeLabel || "the selected camera"} on this computer.`
                : message ||
                  (camera?.streamUrl
                    ? "The USB webcam starts on its own when it is connected; without it, the camera in this computer is used. Use the switch above for the pond camera."
                    : "The USB webcam starts on its own when it is connected. Without it, the camera in this computer is used.")}
              {message && !active && (
                <button
                  type="button"
                  onClick={() => startPreferredCamera()}
                  disabled={starting}
                  className="ml-2 inline-flex min-h-8 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 text-[11px] font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-60"
                >
                  <Icon name="refresh" size={12} /> Try again
                </button>
              )}
            </IconNote>
            <span className={`self-start rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
              {active ? "Live" : "Offline"}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
