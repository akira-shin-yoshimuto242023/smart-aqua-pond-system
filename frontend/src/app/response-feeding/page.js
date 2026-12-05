"use client";

import { useCallback, useEffect, useState } from "react";
import ProtectedPage from "../../components/ProtectedPage";
import PageTitle from "../../components/PageTitle";
import Notice from "../../components/Notice";
import Icon from "../../components/Icon";
import IconNote from "../../components/IconNote";
import DeviceControls from "../../components/DeviceControls";
import { apiRequest } from "../../services/api";

function formatTime(value) {
  return value ? String(value).slice(0, 5) : "—";
}

function isValidGrams(value) {
  const grams = Number(value);
  return Number.isInteger(grams) && grams > 0 && grams <= 999990 && grams % 10 === 0;
}

const FEEDINGS_PER_DAY_OPTIONS = [1, 2, 3, 4, 6, 8, 12, 24];

function getFeedingsPerDay(intervalHours) {
  const hours = Number(intervalHours);
  return Number.isInteger(hours) && hours >= 1 && hours <= 24 && 24 % hours === 0
    ? 24 / hours
    : null;
}

export default function ResponseFeedingPage() {
  const [inventory, setInventory] = useState([]);
  const [feederReading, setFeederReading] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [feedingMode, setFeedingMode] = useState("manual");
  const [manualGrams, setManualGrams] = useState("");
  const [feedTime, setFeedTime] = useState("");
  const [automaticGrams, setAutomaticGrams] = useState("");
  const [intervalHours, setIntervalHours] = useState("");
  const [feedingsPerDay, setFeedingsPerDay] = useState("");
  const [scheduleEnabled, setScheduleEnabled] = useState(true);
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadInventory = useCallback(async () => {
    try {
      const data = await apiRequest("/feed");
      setInventory(data.inventory || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadFeederWeight = useCallback(async () => {
    try {
      const data = await apiRequest("/sensors/latest");
      setFeederReading(data.reading || null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadSchedule = useCallback(async () => {
    try {
      const data = await apiRequest("/feed/schedule");
      const nextSchedule = data.schedule || null;
      setSchedule(nextSchedule);
      if (nextSchedule) {
        setFeedTime(formatTime(nextSchedule.feed_time));
        setAutomaticGrams(String(nextSchedule.amount_grams));
        setIntervalHours(String(nextSchedule.interval_hours));
        setFeedingsPerDay(String(getFeedingsPerDay(nextSchedule.interval_hours) || ""));
        setScheduleEnabled(Boolean(nextSchedule.is_enabled));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setScheduleLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
    loadSchedule();
    loadFeederWeight();
    const interval = window.setInterval(loadFeederWeight, 30000);
    return () => window.clearInterval(interval);
  }, [loadInventory, loadSchedule, loadFeederWeight]);

  async function submitManual(event) {
    event.preventDefault();
    if (!isValidGrams(manualGrams)) {
      setError("Enter grams in multiples of 10 greater than zero.");
      return;
    }

    setBusy(true);
    setMessage("");
    setError("");
    try {
      const result = await apiRequest("/feed/release", {
        method: "POST",
        body: JSON.stringify({ amount_grams: Number(manualGrams) }),
      });
      setMessage(result.message);
      await loadInventory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveSchedule(event) {
    event.preventDefault();
    if (!feedTime) {
      setError("Choose an automatic feeding time.");
      return;
    }
    if (!isValidGrams(automaticGrams)) {
      setError("Enter automatic feed grams in multiples of 10 greater than zero.");
      return;
    }
    const repeatHours = Number(intervalHours);
    if (!Number.isInteger(repeatHours) || repeatHours < 1 || repeatHours > 24) {
      setError("Choose a repeat interval from 1 to 24 hours.");
      return;
    }

    setBusy(true);
    setMessage("");
    setError("");
    try {
      const result = await apiRequest("/feed/schedule", {
        method: "PUT",
        body: JSON.stringify({
          feed_time: feedTime,
          amount_grams: Number(automaticGrams),
          interval_hours: repeatHours,
          is_enabled: scheduleEnabled,
        }),
      });
      setSchedule(result.schedule);
      setEditingSchedule(false);
      setMessage(result.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function editSchedule() {
    if (!schedule) return;
    setFeedTime(formatTime(schedule.feed_time));
    setAutomaticGrams(String(schedule.amount_grams));
    setIntervalHours(String(schedule.interval_hours));
    setFeedingsPerDay(String(getFeedingsPerDay(schedule.interval_hours) || ""));
    setScheduleEnabled(Boolean(schedule.is_enabled));
    setEditingSchedule(true);
    setMessage("");
    setError("");
  }

  function cancelScheduleEdit() {
    if (schedule) {
      setFeedTime(formatTime(schedule.feed_time));
      setAutomaticGrams(String(schedule.amount_grams));
      setIntervalHours(String(schedule.interval_hours));
      setFeedingsPerDay(String(getFeedingsPerDay(schedule.interval_hours) || ""));
      setScheduleEnabled(Boolean(schedule.is_enabled));
    }
    setEditingSchedule(false);
  }

  const feederWeight = feederReading?.feed_weight;
  const scheduledTimesPerDay = getFeedingsPerDay(schedule?.interval_hours);

  return (
    <ProtectedPage>
      <PageTitle
        title="Response & feeding"
        description="Release feed manually or save an editable automatic feeding schedule."
      />

      <div className="space-y-5">
        {message && <Notice type="success">{message}</Notice>}
        {error && <Notice type="error">{error}</Notice>}

        <div className="grid gap-5 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.5fr)]">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-600">Current feeder weight</p>
                <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
                  {feederWeight === null || feederWeight === undefined || feederWeight === ""
                    ? "—"
                    : Number(feederWeight).toFixed(2)}{" "}
                  <span className="text-sm font-medium text-slate-500">kg</span>
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Icon name="weight" size={21} />
              </span>
            </div>

            <IconNote type="info" className="mt-5 text-xs">
              Latest Arduino sensor reading. Refreshes automatically every 30 seconds.
            </IconNote>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Icon name="feed" size={19} />
              </span>
              <div>
                <h2 className="font-bold text-slate-900">Feeding controls</h2>
                <p className="mt-0.5 text-xs text-slate-500">Choose manual release or an automatic schedule.</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 rounded-xl bg-slate-100 p-1 min-[380px]:grid-cols-2" role="tablist" aria-label="Feeding mode">
              {[
                ["manual", "Manual feed", "feed"],
                ["automatic", "Automatic feed", "clock"],
              ].map(([value, label, icon]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={feedingMode === value}
                  onClick={() => setFeedingMode(value)}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold transition sm:gap-2 sm:px-3 sm:text-sm ${
                    feedingMode === value ? "bg-white text-teal-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  <Icon name={icon} size={17} /> {label}
                </button>
              ))}
            </div>

            {feedingMode === "manual" ? (
              <div className="mt-5" role="tabpanel">
                <form onSubmit={submitManual} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                  <div>
                    <label htmlFor="manual-grams" className="block text-sm font-semibold text-slate-700">Amount to release (g)</label>
                    <input
                      id="manual-grams"
                      type="number"
                      min="10"
                      max="999990"
                      step="10"
                      required
                      placeholder="e.g. 100"
                      value={manualGrams}
                      onChange={(event) => setManualGrams(event.target.value)}
                      className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-50"
                  >
                    <Icon name="check" size={17} /> {busy ? "Recording..." : "Release feed"}
                  </button>
                </form>
                <IconNote type="info" className="mt-4 text-xs">
                  Use multiples of 10 g. The release is recorded against feed inventory; current feeder weight comes from the latest Arduino sensor reading.
                </IconNote>
              </div>
            ) : (
              <div className="mt-5" role="tabpanel">
                {scheduleLoading ? (
                  <div className="h-40 animate-pulse rounded-xl bg-slate-100" aria-label="Loading automatic feeding schedule" />
                ) : schedule && !editingSchedule ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm">
                          <Icon name="clock" size={21} />
                        </span>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Scheduled time</p>
                          <p className="mt-1 text-2xl font-bold text-slate-900">{formatTime(schedule.feed_time)}</p>
                        </div>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${schedule.is_enabled ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
                        {schedule.is_enabled ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                      <div>
                        <p className="text-sm font-bold text-slate-800">{schedule.amount_grams} g per release</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {scheduledTimesPerDay
                            ? `${scheduledTimesPerDay} time${scheduledTimesPerDay === 1 ? "" : "s"} per day · every ${schedule.interval_hours} hour${schedule.interval_hours === 1 ? "" : "s"}`
                            : `Every ${schedule.interval_hours} hours`}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">Last recorded run: {schedule.last_run_date || "Not yet"}</p>
                      </div>
                      <button
                        type="button"
                        onClick={editSchedule}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Icon name="note" size={17} /> Edit
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={saveSchedule} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      <div>
                        <label htmlFor="feed-time" className="block text-sm font-semibold text-slate-700">Feeding time</label>
                        <input
                          id="feed-time"
                          type="time"
                          required
                          value={feedTime}
                          onChange={(event) => setFeedTime(event.target.value)}
                          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                        />
                      </div>
                      <div>
                        <label htmlFor="automatic-grams" className="block text-sm font-semibold text-slate-700">Amount per release (g)</label>
                        <input
                          id="automatic-grams"
                          type="number"
                          min="10"
                          max="999990"
                          step="10"
                          required
                          placeholder="e.g. 100"
                          value={automaticGrams}
                          onChange={(event) => setAutomaticGrams(event.target.value)}
                          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                        />
                      </div>
                      <div>
                        <label htmlFor="feedings-per-day" className="block text-sm font-semibold text-slate-700">Feedings per day</label>
                        <select
                          id="feedings-per-day"
                          value={feedingsPerDay}
                          onChange={(event) => {
                            const times = Number(event.target.value);
                            setFeedingsPerDay(event.target.value);
                            if (times > 0) setIntervalHours(String(24 / times));
                          }}
                          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                        >
                          <option value="">Choose or use interval</option>
                          {FEEDINGS_PER_DAY_OPTIONS.map((times) => (
                            <option key={times} value={times}>{times} time{times === 1 ? "" : "s"} per day</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="interval-hours" className="block text-sm font-semibold text-slate-700">Repeat every (hours)</label>
                        <input
                          id="interval-hours"
                          type="number"
                          min="1"
                          max="24"
                          step="1"
                          required
                          placeholder="e.g. 2"
                          value={intervalHours}
                          onChange={(event) => {
                            setIntervalHours(event.target.value);
                            setFeedingsPerDay(String(getFeedingsPerDay(event.target.value) || ""));
                          }}
                          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                        />
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-500">
                      Choose either feedings per day or a repeat interval. For example, 3 times per day repeats every 8 hours from the feeding time.
                    </p>

                    <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={scheduleEnabled}
                        onChange={(event) => setScheduleEnabled(event.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-teal-700"
                      />
                      Enable automatic feeding
                    </label>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-50"
                      >
                        <Icon name="clock" size={17} /> {busy ? "Saving..." : schedule ? "Save schedule changes" : "Save automatic schedule"}
                      </button>
                      {schedule && (
                        <button
                          type="button"
                          onClick={cancelScheduleEdit}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                )}

                <IconNote type="info" className="mt-4 text-xs">
                  Releases start at the chosen time and repeat every 1–24 hours. Choose times per day or an interval; the backend checks every 30 seconds while running.
                </IconNote>
              </div>
            )}
          </section>
        </div>

        <DeviceControls className="mt-0" />

        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Icon name="records" size={19} />
            </span>
            <div>
              <h2 className="font-bold text-slate-900">Feed inventory history</h2>
              <p className="mt-0.5 text-xs text-slate-500">{inventory.length} records loaded</p>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {inventory.map((row) => (
              <article key={row.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm font-bold text-slate-800">
                    <Icon name="calendar" size={17} className="text-teal-700" /> {row.date}
                  </p>
                  <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800">{row.current_stock_kg} kg</span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-sm">
                  <div><dt className="text-xs text-slate-500">Added</dt><dd className="font-semibold">{row.feed_added_kg} kg</dd></div>
                  <div><dt className="text-xs text-slate-500">Consumed</dt><dd className="font-semibold">{row.feed_consumed_kg} kg</dd></div>
                </dl>
              </article>
            ))}
            {!inventory.length && <IconNote type="info">No feed inventory records yet.</IconNote>}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Added kg</th>
                  <th className="p-3">Consumed kg</th>
                  <th className="p-3">Stock kg</th>
                </tr>
              </thead>
              <tbody>
                {inventory.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                    <td className="p-3 font-medium">{row.date}</td>
                    <td className="p-3">{row.feed_added_kg}</td>
                    <td className="p-3">{row.feed_consumed_kg}</td>
                    <td className="p-3 font-semibold text-teal-800">{row.current_stock_kg}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!inventory.length && <p className="py-4 text-sm text-slate-500">No feed inventory records yet.</p>}
          </div>
        </section>
      </div>
    </ProtectedPage>
  );
}
