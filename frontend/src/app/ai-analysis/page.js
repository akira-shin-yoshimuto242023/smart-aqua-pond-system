
"use client";

import { useCallback, useEffect, useState } from "react";
import ProtectedPage from "../../components/ProtectedPage";
import PageTitle from "../../components/PageTitle";
import Notice from "../../components/Notice";
import Icon from "../../components/Icon";
import IconNote from "../../components/IconNote";
import LiveCamera from "../../components/LiveCamera";
import { FishCarePanels } from "../../components/PondMonitorSection";
import { apiRequest, API_ORIGIN } from "../../services/api";

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString();
}

function AlertCard({ alert, onResolve, resolving }) {
  const [imageError, setImageError] = useState(false);

  return (
    <article className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
      <div className="flex flex-col gap-4 sm:flex-row">
        {/* Alert image or placeholder */}
        <div className="flex h-36 w-full shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#101820] sm:w-40">
          {alert.image_path && !imageError ? (
            <img
              src={`${API_ORIGIN}${alert.image_path}`}
              alt={`Image associated with ${alert.alert_type}`}
              onError={() => setImageError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="text-center text-slate-400">
              <Icon name="image" size={28} className="mx-auto" />
              <p className="mt-2 text-sm font-medium">No image available</p>
              <p className="mt-1 text-xs text-slate-500">No frame was saved with this alert.</p>
            </div>
          )}
        </div>

        {/* Alert information */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="break-words font-bold text-slate-900 [overflow-wrap:anywhere]">
                {alert.alert_type}
              </h3>

              <p className="mt-1 break-words text-sm text-slate-500 [overflow-wrap:anywhere]">
                {alert.species}
              </p>
            </div>

            <span
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                alert.is_resolved
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {alert.is_resolved ? "Resolved" : "Needs review"}
            </span>
          </div>

          <p className="mt-3 break-words text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere]">
            {alert.probable_cause ||
              "No suggested context recorded."}
          </p>

          <p className="mt-3 break-words text-xs text-slate-400 [overflow-wrap:anywhere]">
            {formatDate(alert.timestamp)}
          </p>

          {!alert.is_resolved && (
            <button
              type="button"
              onClick={() => onResolve(alert.id)}
              disabled={resolving}
              className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {resolving ? "Updating..." : "Mark resolved"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AIAnalysisPage() {
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resolvingId, setResolvingId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Retrieve alerts from the database.
  const load = useCallback(async () => {
    try {
      const data = await apiRequest("/alerts");
      setAlerts(data.alerts || []);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Mark an alert as resolved.
  async function resolve(id) {
    setResolvingId(id);
    setError("");

    try {
      await apiRequest(`/alerts/${id}/resolve`, {
        method: "PATCH",
        body: "{}",
      });

      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setResolvingId(null);
    }
  }

  return (
    <ProtectedPage>
      <PageTitle
        title="AI analysis & alerts"
        description="Review the live camera and manage recorded pond observations."
      />

      <IconNote type="info" className="mb-5">
        Fish and handling alerts come from the trained camera model; the lethargy reading uses a movement threshold.
      </IconNote>

      {error && (
        <div className="mt-4">
          <Notice type="error">{error}</Notice>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,1fr)]">
        <LiveCamera />

        {/* Database-backed alerts */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-bold text-slate-900">
              <Icon name="alert" size={19} className="text-teal-700" /> AI Alerts
            </h2>

            <span className="text-xs text-slate-500">
              {alerts.length} records
            </span>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Loading alerts...
            </p>
          ) : alerts.length === 0 ? (
            <IconNote type="success">No alerts have been recorded.</IconNote>
          ) : (
            <div className="space-y-3">
              {alerts.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  onResolve={resolve}
                  resolving={resolvingId === alert.id}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-8">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Fish care insights</h2>
          <p className="mt-1 text-sm text-slate-500">Temperature-based stocking guidance and symptom-based health screening.</p>
        </div>
        <div className="grid items-stretch gap-4 sm:gap-5 md:grid-cols-2">
          <FishCarePanels />
        </div>
      </section>
    </ProtectedPage>
  );
}
