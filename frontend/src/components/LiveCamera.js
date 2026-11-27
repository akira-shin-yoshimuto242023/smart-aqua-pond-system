"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import IconNote from "./IconNote";
import { apiRequest } from "../services/api";

export default function LiveCamera({ autoStart = false, title = "Live Footage" }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [camera, setCamera] = useState(null);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState("");
  const [streamFailed, setStreamFailed] = useState(false);
  const [streamAttempt, setStreamAttempt] = useState(0);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  const startCamera = useCallback(async () => {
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
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setActive(true);
    } catch (err) {
      if (err.name === "NotAllowedError") {
        setMessage("Camera permission was denied. Allow camera access in the browser, then try again.");
      } else if (err.name === "NotFoundError") {
        setMessage("No USB camera was found. Connect the webcam, then try again.");
      } else {
        setMessage(`Could not start the camera (${err.name}).`);
      }
    } finally {
      setStarting(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    let cancelled = false;

    apiRequest("/camera")
      .then((data) => {
        if (cancelled) return;
        setCamera(data.camera);
        if (data.camera?.mode === "usb" && autoStart) startCamera();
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
  }, [autoStart, startCamera]);

  const usingStream = camera?.mode === "stream" && camera.streamUrl;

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

        {usingStream ? (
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
        ) : (
          <button
            type="button"
            onClick={active ? stopCamera : startCamera}
            disabled={starting}
            className={`inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto ${active ? "bg-red-600 hover:bg-red-700" : "bg-teal-700 hover:bg-teal-800"}`}
          >
            {starting ? "Starting..." : active ? "Stop camera" : "Start camera"}
          </button>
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
              ? "Stream error. Use Reload after checking the camera connection."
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
                <p className="mt-3 text-sm font-semibold text-white">Pond camera is off</p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  {starting ? "Requesting camera access..." : "Start the camera or allow access when your browser asks."}
                </p>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <IconNote type={message ? "warning" : "info"} className="flex-1 text-xs">
              {active
                ? "Showing the USB webcam connected to this computer."
                : message || "The dashboard requests camera access automatically. You can stop it at any time."}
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
