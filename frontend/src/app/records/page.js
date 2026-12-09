"use client";

import { useEffect, useState } from "react";
import ProtectedPage from "../../components/ProtectedPage";
import PageTitle from "../../components/PageTitle";
import Notice from "../../components/Notice";
import Icon from "../../components/Icon";
import IconNote from "../../components/IconNote";
import { apiRequest } from "../../services/api";

const sections = [
  {
    title: "Sensor readings",
    icon: "temperature",
    key: "readings",
    fields: [
      ["timestamp", "Timestamp"],
      ["temperature", "Temperature °C"],
      ["ph_level", "pH"],
      ["ammonia_level", "Ammonia mg/L"],
      ["water_level", "Water level cm"],
      ["tds_ppm", "TDS ppm"],
      ["turbidity_voltage", "Turbidity V"],
      ["feed_weight", "Feed kg"],
      ["status", "Status"],
    ],
  },
  {
    title: "AI observations",
    icon: "alert",
    key: "alerts",
    fields: [
      ["timestamp", "Timestamp"],
      ["alert_type", "Alert type"],
      ["species", "Species"],
      ["probable_cause", "Probable cause"],
      ["is_resolved", "Resolved"],
    ],
  },
  {
    title: "Feed inventory",
    icon: "feed",
    key: "feed",
    fields: [
      ["date", "Date"],
      ["feed_added_kg", "Added kg"],
      ["feed_consumed_kg", "Consumed kg"],
      ["current_stock_kg", "Stock kg"],
    ],
  },
  {
    title: "Fish inventory",
    icon: "fish",
    key: "fish",
    fields: [
      ["species", "Species"],
      ["status", "Status"],
      ["date_added", "Date added"],
      ["estimated_weight_grams", "Weight g"],
      ["cause_of_death", "Cause of death"],
    ],
  },
];

function displayValue(field, value) {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "is_resolved") return value ? "Yes" : "No";
  return String(value);
}

function RecordSection({ title, icon, rows, fields }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <Icon name={icon} size={19} />
        </span>
        <div>
          <h2 className="font-bold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{rows.length} records</p>
        </div>
      </div>

      <div className="space-y-3 md:hidden">
        {rows.map((row) => (
          <article key={row.id} className="rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Record #{row.id}</p>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              {fields.map(([field, label]) => (
                <div key={field} className="min-w-0">
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-0.5 break-words text-sm font-medium text-slate-800">{displayValue(field, row[field])}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
        {!rows.length && <IconNote type="info">No records available.</IconNote>}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[650px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>{fields.map(([field, label]) => <th key={field} className="p-3 font-semibold">{label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                {fields.map(([field]) => (
                  <td key={field} className="max-w-xs break-words p-3 text-slate-600">{displayValue(field, row[field])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="py-3 text-sm text-slate-500">No records available.</p>}
      </div>
    </section>
  );
}

export default function RecordsPage() {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/records").then((data) => setRecords(data.records)).catch((err) => setError(err.message));
  }, []);

  return (
    <ProtectedPage>
      <PageTitle
        title="Operational records"
        description="A combined view of readings, AI observations, feed inventory, and fish inventory."
      />

      <div className="space-y-5">
        {error && <Notice type="error">{error}</Notice>}
        {!records && !error && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500" role="status">
            Loading records...
          </div>
        )}
        {records && sections.map((section) => (
          <RecordSection
            key={section.key}
            title={section.title}
            icon={section.icon}
            rows={records[section.key] || []}
            fields={section.fields}
          />
        ))}
      </div>
    </ProtectedPage>
  );
}
