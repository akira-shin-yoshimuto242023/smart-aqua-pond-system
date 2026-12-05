"use client";

import { useCallback, useEffect, useState } from "react";
import ProtectedPage from "../../components/ProtectedPage";
import PageTitle from "../../components/PageTitle";
import Notice from "../../components/Notice";
import Icon from "../../components/Icon";
import IconNote from "../../components/IconNote";
import { apiRequest } from "../../services/api";

const SENSOR_ICONS = {
  temperature: "temperature",
  ph_level: "droplet",
  ammonia_level: "ammonia",
  feed_weight: "weight",
};

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20";

function emptyForm(sensor) {
  return {
    scale: String(sensor ? sensor.scale : 1),
    offset: String(sensor ? sensor.offset : 0),
    raw1: "",
    ref1: "",
    raw2: "",
    ref2: "",
    previewRaw: "",
  };
}

function computeFromPoints(form) {
  if (form.raw1 === "" || form.ref1 === "" || form.raw2 === "" || form.ref2 === "") return null;

  const raw1 = Number(form.raw1);
  const ref1 = Number(form.ref1);
  const raw2 = Number(form.raw2);
  const ref2 = Number(form.ref2);

  if (![raw1, ref1, raw2, ref2].every(Number.isFinite) || raw1 === raw2) return null;

  const scale = (ref2 - ref1) / (raw2 - raw1);
  return { scale: Number(scale.toFixed(6)), offset: Number((ref1 - scale * raw1).toFixed(6)) };
}

function previewValue(sensor, form) {
  if (form.previewRaw === "") return null;

  const raw = Number(form.previewRaw);
  const scale = Number(form.scale);
  const offset = Number(form.offset);

  if (!Number.isFinite(raw) || !Number.isFinite(scale) || !Number.isFinite(offset)) return null;
  return (raw * scale + offset).toFixed(sensor.decimals);
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function SensorCalibrationPage() {
  const [sensors, setSensors] = useState([]);
  const [forms, setForms] = useState({});
  const [latest, setLatest] = useState(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [feedback, setFeedback] = useState({});

  const load = useCallback(async () => {
    try {
      const data = await apiRequest("/sensors/calibrations");
      const list = data.sensors || [];
      setSensors(list);
      setForms(Object.fromEntries(list.map((sensor) => [sensor.key, emptyForm(sensor)])));
      setSetupRequired(Boolean(data.setupRequired));
      setError("");

      try {
        const latestData = await apiRequest("/sensors/latest");
        setLatest(latestData.reading || null);
      } catch {
        setLatest(null);
      }
    } catch (err) {
      setError(err.message || "Unable to load sensor calibrations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function updateField(key, field, value) {
    setForms((current) => ({ ...current, [key]: { ...current[key], [field]: value } }));
  }

  function note(key, type, text) {
    setFeedback((current) => ({ ...current, [key]: { type, text } }));
  }

  function calculate(sensor) {
    const points = computeFromPoints(forms[sensor.key]);
    if (!points) {
      note(sensor.key, "error", "Enter two different raw values and the reference value measured for each.");
      return;
    }

    setForms((current) => ({
      ...current,
      [sensor.key]: { ...current[sensor.key], scale: String(points.scale), offset: String(points.offset) },
    }));
    note(sensor.key, "success", "Scale and offset calculated. Check the preview, then save.");
  }

  async function save(sensor) {
    const form = forms[sensor.key];
    const scale = Number(form.scale);
    const offset = Number(form.offset);

    if (!Number.isFinite(scale) || scale <= 0) {
      note(sensor.key, "error", "Scale must be a positive number. Calculate it from two points or enter it directly.");
      return;
    }
    if (!Number.isFinite(offset)) {
      note(sensor.key, "error", "Offset must be a number.");
      return;
    }

    setBusyKey(sensor.key);
    try {
      const data = await apiRequest(`/sensors/calibrations/${sensor.key}`, {
        method: "PUT",
        body: JSON.stringify({ scale, offset }),
      });
      setSensors((current) => current.map((item) => (item.key === sensor.key ? { ...item, ...data.sensor } : item)));
      setForms((current) => ({
        ...current,
        [sensor.key]: { ...current[sensor.key], scale: String(data.sensor.scale), offset: String(data.sensor.offset) },
      }));
      note(sensor.key, "success", data.message);
    } catch (err) {
      note(sensor.key, "error", err.message || "Unable to save the calibration.");
    } finally {
      setBusyKey("");
    }
  }

  return (
    <ProtectedPage>
      <PageTitle
        title="Sensor calibration"
        description="Calibrate each probe with two known reference points. Calibration is stored on the server and applied by the backend to every reading the Arduino posts, so a probe can be recalibrated without reflashing the board."
      />

      <div className="space-y-5">
        {error && <Notice type="error">{error}</Notice>}

        {setupRequired && (
          <Notice type="warning">
            The calibration table does not exist yet. Run <code>npm run migrate:schema</code> in the
            <code> backend</code> folder, then reload this page.
          </Notice>
        )}

        {loading && <p className="text-sm text-slate-500">Loading calibrations...</p>}

        <div className="grid gap-4 xl:grid-cols-2">
          {sensors.map((sensor) => {
            const form = forms[sensor.key] || emptyForm(sensor);
            const reading = latest ? latest[sensor.key] : null;
            const preview = previewValue(sensor, form);
            const saving = busyKey === sensor.key;
            const message = feedback[sensor.key];

            return (
              <article
                key={sensor.key}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                      <Icon name={SENSOR_ICONS[sensor.key] || "activity"} size={18} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="break-words text-sm font-bold text-slate-900">{sensor.label}</h2>
                      <p className="text-xs text-slate-500">Measured in {sensor.unit}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Latest stored</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">
                      {reading === null || reading === undefined ? "—" : `${reading} ${sensor.unit}`}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-500">{sensor.hint}</p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <fieldset className="rounded-xl border border-slate-200 p-3">
                    <legend className="px-1 text-xs font-bold text-slate-600">Point 1</legend>
                    <label className="block text-xs font-semibold text-slate-600">
                      Raw value from device
                      <input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={form.raw1}
                        onChange={(event) => updateField(sensor.key, "raw1", event.target.value)}
                        className={inputClass}
                      />
                    </label>
                    <label className="mt-2 block text-xs font-semibold text-slate-600">
                      True value ({sensor.unit})
                      <input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={form.ref1}
                        onChange={(event) => updateField(sensor.key, "ref1", event.target.value)}
                        className={inputClass}
                      />
                    </label>
                  </fieldset>

                  <fieldset className="rounded-xl border border-slate-200 p-3">
                    <legend className="px-1 text-xs font-bold text-slate-600">Point 2</legend>
                    <label className="block text-xs font-semibold text-slate-600">
                      Raw value from device
                      <input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={form.raw2}
                        onChange={(event) => updateField(sensor.key, "raw2", event.target.value)}
                        className={inputClass}
                      />
                    </label>
                    <label className="mt-2 block text-xs font-semibold text-slate-600">
                      True value ({sensor.unit})
                      <input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        value={form.ref2}
                        onChange={(event) => updateField(sensor.key, "ref2", event.target.value)}
                        className={inputClass}
                      />
                    </label>
                  </fieldset>
                </div>

                <button
                  type="button"
                  onClick={() => calculate(sensor)}
                  className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Icon name="refresh" size={16} />
                  Calculate scale &amp; offset
                </button>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Scale (gain)
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={form.scale}
                      onChange={(event) => updateField(sensor.key, "scale", event.target.value)}
                      className={inputClass}
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    Offset
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={form.offset}
                      onChange={(event) => updateField(sensor.key, "offset", event.target.value)}
                      className={inputClass}
                    />
                  </label>
                </div>

                <div className="mt-3 rounded-xl bg-slate-50 p-3">
                  <label className="block text-xs font-semibold text-slate-600">
                    Check a raw value
                    <input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={form.previewRaw}
                      onChange={(event) => updateField(sensor.key, "previewRaw", event.target.value)}
                      className={inputClass}
                      placeholder="Raw value the probe reports"
                    />
                  </label>
                  <p className="mt-2 text-xs text-slate-600">
                    Calibrated result:{" "}
                    <strong className="text-slate-900">
                      {preview === null ? "—" : `${preview} ${sensor.unit}`}
                    </strong>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    calibrated = raw × scale + offset
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => save(sensor)}
                    disabled={saving}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
                  >
                    <Icon name="check" size={16} />
                    {saving ? "Saving..." : "Save calibration"}
                  </button>
                  <span className="text-[11px] text-slate-400">
                    Updated: {formatDate(sensor.updated_at)}
                  </span>
                </div>

                {message && (
                  <IconNote type={message.type} className="mt-3 text-xs">
                    {message.text}
                  </IconNote>
                )}
              </article>
            );
          })}
        </div>

        <IconNote type="info">
          The device widget posts raw values to <code>POST /api/sensors/readings</code> with the
          <code> x-device-key</code> header. A value that calibrates outside the range the database can store is
          rejected with a 400, so a wrong scale cannot silently save a bad reading. Recalibrating affects new
          readings only; existing rows keep the values they were stored with.
        </IconNote>
      </div>
    </ProtectedPage>
  );
}
