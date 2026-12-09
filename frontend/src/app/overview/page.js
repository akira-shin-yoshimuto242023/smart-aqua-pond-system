"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import ProtectedPage from "../../components/ProtectedPage";
import PageTitle from "../../components/PageTitle";
import MetricCard from "../../components/MetricCard";
import Notice from "../../components/Notice";
import Icon from "../../components/Icon";
import IconNote from "../../components/IconNote";
import PondMonitorSection from "../../components/PondMonitorSection";
import DeviceControls from "../../components/DeviceControls";

import { apiRequest } from "../../services/api";

const databaseModules = [
  {
    title: "AI alerts",
    description: "Review generated alerts and their resolution status.",
    href: "/ai-analysis",
    table: "ai_alerts",
    icon: "alert",
  },
  {
    title: "Fish inventory",
    description: "Monitor fish species, population status, and estimated weight.",
    href: "/fish-inventory",
    table: "fish_inventory",
    icon: "fish",
  },
  {
    title: "Feed inventory",
    description: "Track feed additions, consumption, and available stock.",
    href: "/response-feeding",
    table: "feed_inventory",
    icon: "feed",
  },
  {
    title: "User management",
    description: "Manage system accounts and their assigned roles.",
    href: "/operator",
    table: "users",
    icon: "user",
  },
];

function formatValue(value, decimals = 1) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const number = Number(value);

  return Number.isFinite(number) ? number.toFixed(decimals) : value;
}

function formatWaterLevel(value) {
  if (value === null || value === undefined) return "—";
  // If > 100cm, warn it is too far
  if (value > 100) return "FAR";
  return `${value} cm`;
}

function formatTimestamp(timestamp) {
  if (!timestamp) return "No recorded timestamp";

  // MySQL DATETIME values are stored without timezone information.
  // Display the original database value rather than silently converting it.
  return String(timestamp);
}

function getStatusStyle(status) {
  const normalized = String(status || "").toUpperCase();

  if (normalized.includes("NORMAL")) {
    return "bg-emerald-100 text-emerald-800";
  }

  if (normalized.includes("WARNING") || normalized.includes("CAUTION")) {
    return "bg-amber-100 text-amber-800";
  }

  if (normalized.includes("CRITICAL") || normalized.includes("DANGER")) {
    return "bg-red-100 text-red-800";
  }

  return "bg-slate-100 text-slate-700";
}

export default function OverviewPage() {
  const [reading, setReading] = useState(null);
  const [readings, setReadings] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setBusy(true);
    // if (!reading) setLoading(true);
    try {
      const [latest, history] = await Promise.all([
        apiRequest("/sensors/latest"),
        apiRequest("/sensors/readings?limit=8"),
      ]);

      setReading(latest.reading || null);
      setReadings(history.readings || []);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load sensor readings.");
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }

  useEffect(() => {
    // 1. Fetch immediately when page loads
    load();

    // 2. Set up a "Heartbeat" to fetch every 3 seconds
    const interval = setInterval(() => {
      load();
    }, 3000); 

    // 3. Clean up the interval if the user leaves the page
    return () => clearInterval(interval);
  }, []);

  return (
    <ProtectedPage>
      <PageTitle
        title="Pond overview"
        description="Monitor live conditions, review alerts, and keep fish care on track."
        action={
          <button
            type="button"
            onClick={load}
            disabled={busy}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 sm:w-auto"
          >
            <Icon name="refresh" size={17} className={busy ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      />

      {error && (
        <div className="mb-5">
          <Notice type="error">{error}</Notice>
        </div>
      )}

      {/* Sensor measurement summary */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Latest sensor measurements
            </h2>
          </div>

          <Link
            href="/records"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-700 hover:text-teal-900"
          >
            View sensor history →
          </Link>
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading sensor measurements...
          </div>
        ) : (
          <>
           <div className="grid grid-cols-1 items-stretch gap-3 min-[380px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
  <MetricCard
    label="Temperature"
    value={formatValue(reading?.temperature)}
    unit="°C"
    note="Recorded water temperature"
    icon="temperature"
    href="/records"
  />

  <MetricCard
    label="pH level"
    value={formatValue(reading?.ph_level)}
    unit="pH"
    note="Recorded acidity / alkalinity"
    icon="droplet"
    href="/records"
  />

  <MetricCard
    label="Ammonia level"
    value={formatValue(reading?.ammonia_level, 2)}
    unit="mg/L"
    note="Recorded ammonia measurement"
    icon="ammonia"
    href="/records"
  />

  <MetricCard
    label="Water Level"
    value={formatWaterLevel(reading?.water_level)}
    unit=""
    note="Distance from sensor"
    icon="water"
    href="/records"
  />

  <MetricCard
    label="TDS"
    value={formatValue(reading?.tds_ppm, 0)}
    unit="ppm"
    note="Total dissolved solids"
    icon="droplet"
    href="/records"
  />

  <MetricCard
    label="Turbidity"
    value={formatValue(reading?.turbidity_voltage, 2)}
    unit="V"
    note="Water clarity level"
    icon="droplet"
    href="/records"
  />

  <MetricCard
    label="Feed Weight"
    value={formatValue(reading?.feed_weight, 2)}
    unit="kg"
    note="Feed weight saved with this reading"
    icon="weight"
    href="/records"
  />
</div>
          </>
        )}

        <DeviceControls />
      </section>

      <PondMonitorSection />

      {/* Recent sensor history */}
      <section className="mt-6 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-slate-900">Recent sensor readings</h2>
            <p className="mt-1 text-sm text-slate-500">
              Latest eight records from sensor_readings
            </p>
          </div>

          <span className="text-xs text-slate-500">
            {readings.length} records loaded
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:hidden">
          {readings.map((row) => (
            <Link
              key={row.id}
              href="/records"
              aria-label={`View sensor record ${row.id}`}
              className="block h-full rounded-xl border border-slate-200 p-3.5 transition hover:border-teal-300 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-500">Record #{row.id}</p>
                  <p className="mt-1 break-words text-sm font-medium text-slate-800">{formatTimestamp(row.timestamp)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${getStatusStyle(row.status)}`}>
                  {row.status || "UNKNOWN"}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-sm">
                <div><dt className="text-xs text-slate-500">Temperature</dt><dd className="font-semibold">{formatValue(row.temperature)} °C</dd></div>
                <div><dt className="text-xs text-slate-500">pH level</dt><dd className="font-semibold">{formatValue(row.ph_level)}</dd></div>
                <div><dt className="text-xs text-slate-500">Ammonia</dt><dd className="font-semibold">{formatValue(row.ammonia_level, 2)} mg/L</dd></div>
                <div><dt className="text-xs text-slate-500">Feed</dt><dd className="font-semibold">{formatValue(row.feed_weight, 2)} kg</dd></div>
              </dl>
            </Link>
          ))}
          {!readings.length && !loading && (
            <IconNote type="info">No historical readings found.</IconNote>
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
  <th className="p-3">Timestamp</th>
  <th className="p-3">Temp °C</th>
  <th className="p-3">pH</th>
  <th className="p-3">NH3 mg/L</th>
  <th className="p-3">Water Lvl</th>
  <th className="p-3">TDS</th>
  <th className="p-3">Turb</th>
  <th className="p-3">Feed kg</th>
  <th className="p-3">Status</th>
</tr>
            </thead>

            <tbody>
              {readings.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                >
                  <td className="p-3 font-medium">{formatTimestamp(row.timestamp)}</td>
                  <td className="p-3">{formatValue(row.temperature)}</td>
                  <td className="p-3">{formatValue(row.ph_level)}</td>
                  <td className="p-3">{formatValue(row.ammonia_level, 2)}</td>
                  <td className="p-3">{formatWaterLevel(row.water_level)}</td>
                  <td className="p-3">{formatValue(row.tds_ppm, 0)}</td>
                  <td className="p-3">{formatValue(row.turbidity_voltage, 2)}</td>
<td className="p-3">{formatValue(row.feed_weight, 2)}</td>
                  <td className="p-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(
                        row.status,
                      )}`}
                    >
                      {row.status || "UNKNOWN"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!readings.length && !loading && (
            <p className="py-8 text-center text-sm text-slate-500">
              No historical readings found.
            </p>
          )}
        </div>
      </section>

      {/* Other database modules */}
      <section className="mt-8">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">
            Database modules
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Other information maintained by the Smart Aqua system.
          </p>
        </div>

        <div className="grid items-stretch gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {databaseModules.map((module) => (
            <Link
              key={module.href}
              href={module.href}
              className="group block h-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                  <Icon name={module.icon} size={21} />
                </div>

                <span className="hidden text-xs text-slate-400 sm:inline">{module.table}</span>
              </div>

              <h3 className="mt-4 font-bold text-slate-900 group-hover:text-teal-800">
                {module.title}
              </h3>

              <p className="mt-1 text-sm leading-relaxed text-slate-500">
                {module.description}
              </p>

              <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-teal-700">
                Open module <Icon name="arrow" size={16} />
              </p>
            </Link>
          ))}
        </div>
      </section>
    </ProtectedPage>
  );
}
