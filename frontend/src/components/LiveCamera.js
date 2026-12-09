"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import IconNote from "./IconNote";
import { apiRequest } from "../services/api";

const DEVICE_ID_KEY = "smart-aqua-camera-device-id";

function savedDeviceId() {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(DEVICE_ID_KEY) || "";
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
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          ...(nextId ? { deviceId: { exact: nextId } } : {}),
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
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
    } catch (err) {
      if (err.name === "NotAllowedError") {
        setMessage("Camera permission was denied. Allow camera access in the browser, then try again.");
      } else if (err.name === "NotFoundError") {
        setMessage("No USB camera was found. Connect the webcam, then try again.");
      } else if (err.name === "OverconstrainedError") {
        // The saved camera was unplugged, so list what is attached now and let it be re-picked.
        window.localStorage.removeItem(DEVICE_ID_KEY);
        setDeviceId("");
        setDevices(
          (await navigator.mediaDevices.enumerateDevices()).filter(
            (device) => device.kind === "videoinput"
          )
        );
        setMessage("That camera is not available right now. Pick another one.");
      } else {
        setMessage(`Could not start the camera (${err.name}).`);
      }
    } finally {
      setStarting(false);
    }
  }, [stopCamera]);

  const selectDevice = (id) => {
    setDeviceId(id);
    window.localStorage.setItem(DEVICE_ID_KEY, id);
    startCamera(id);
  };

  useEffect(() => {
    let cancelled = false;

    apiRequest("/camera")
      .then((data) => {
        if (cancelled) return;
        setCamera(data.camera);
        if (data.camera?.mode === "usb") {
          const saved = savedDeviceId();
          setDeviceId(saved);
          startCamera(saved);
        }
      })
      .catch((err) => {
        if (!cancelled) setMessage(err.message);
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [startCamera]);

  const usingStream = camera?.mode === "stream" && camera.streamUrl;
  const activeLabel = devices.find((device) => device.deviceId === deviceId)?.label;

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

        {usingStream && (
          <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${streamFailed ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}>
              {streamFailed ? "Stream unavailable" : "Stream configured"}
            </span>
            <button
              type="button"
              onClick={() => {
                setStreamFailed(false);
                setStreamAttempt((value) => value + 1);
              }}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
            >
              <Icon name="refresh" size={14} /> Reload
            </button>
          </div>
        )}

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
                <p>The configured camera stream could not be loaded. Check the device address and network.</p>
              </div>
            )}
          </div>
          <IconNote type={streamFailed ? "warning" : "info"} className="mt-3 text-xs">
            {streamFailed
              ? "Stream error. Retrying automatically; use Reload after checking the camera connection."
              : "Streaming from the camera device address configured on the server."}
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

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <IconNote type={message ? "warning" : "info"} className="flex-1 text-xs">
              {active
                ? `Showing ${activeLabel || "the selected camera"} on this computer.`
                : message || "The pond camera starts automatically when this page opens."}
              {message && !active && (
                <button
                  type="button"
                  onClick={() => startCamera(deviceId)}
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
