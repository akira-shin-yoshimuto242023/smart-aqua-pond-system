"use client";

import { useCallback, useEffect, useState } from "react";
import Icon from "./Icon";
import IconNote from "./IconNote";
import { apiRequest } from "../services/api";

const CONTROL_ICONS = {
  inlet_pump: "droplet",
  outlet_pump: "arrow",
  fans: "activity",
  peristaltic_actuator: "feed",
};

export default function DeviceControls({ className = "" }) {
  const [controls, setControls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await apiRequest("/controls");
      setControls(data.controls || []);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load device controls.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleControl(control) {
    setBusyKey(control.key);
    setMessage("");
    setError("");
    try {
      const result = await apiRequest(`/controls/${control.key}`, {
        method: "PATCH",
        body: JSON.stringify({ is_on: !control.is_on }),
      });
      setControls((current) => current.map((item) => item.key === control.key ? result.control : item));
      setMessage(result.message);
    } catch (err) {
      setError(err.message || "Unable to update the device control.");
      await load();
    } finally {
      setBusyKey("");
    }
  }

  return (
    <section className={`mt-4 rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4 ${className}`}>
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
          <Icon name="activity" size={16} />
        </span>
        <h2 className="text-sm font-bold text-slate-900">Device controls</h2>
      </div>

      {(message || error) && (
        <div className="mb-3 space-y-2" aria-live="polite">
          {message && <IconNote type="success" className="text-xs">{message}</IconNote>}
          {error && <IconNote type="error" className="text-xs">{error}</IconNote>}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:gap-3 lg:grid-cols-4" aria-label="Loading device controls">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-14 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : controls.length ? (
        <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:gap-3 lg:grid-cols-4">
          {controls.map((control) => {
            const updating = busyKey === control.key;
            return (
              <button
                key={control.key}
                type="button"
                role="switch"
                aria-checked={control.is_on}
                aria-label={`Turn ${control.label.toLowerCase()} ${control.is_on ? "off" : "on"}`}
                disabled={updating}
                onClick={() => toggleControl(control)}
                className={`flex min-h-14 items-center justify-between gap-2 rounded-lg border p-2.5 text-left transition disabled:opacity-60 ${
                  control.is_on
                    ? "border-teal-300 bg-teal-50 hover:border-teal-400"
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${control.is_on ? "bg-teal-700 text-white" : "bg-white text-slate-500"}`}>
                    <Icon name={CONTROL_ICONS[control.key] || "activity"} size={15} />
                  </span>
                  <span className="min-w-0 break-words text-[11px] font-semibold leading-tight text-slate-800 [overflow-wrap:anywhere]">
                    {updating ? "Updating..." : control.label}
                  </span>
                </div>
                <span className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${control.is_on ? "bg-teal-700" : "bg-slate-300"}`}>
                  <span className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${control.is_on ? "translate-x-4" : "translate-x-0"}`} />
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <IconNote type="info" className="mt-3 text-[10px]">
        Relay states are saved by the backend and applied by the Arduino when it is online.
      </IconNote>
    </section>
  );
}
