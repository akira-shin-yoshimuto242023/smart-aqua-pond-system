"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

import LiveCamera from "./LiveCamera";
import Notice from "./Notice";
import Icon from "./Icon";
import IconNote from "./IconNote";
import { apiRequest } from "../services/api";

const SYMPTOMS = [
  ["lethargy", "Lethargy"],
  ["loss_of_appetite", "Loss of appetite"],
  ["rapid_breathing", "Rapid breathing"],
  ["gasping", "Gasping at surface"],
  ["flashing", "Flashing or rubbing"],
  ["white_spots", "White spots"],
  ["red_gills", "Red or swollen gills"],
  ["body_sores", "Sores or ulcers"],
  ["cloudy_skin", "Cloudy skin"],
  ["clamped_fins", "Clamped fins"],
  ["upside_down", "Swimming upside down"],
];

const riskStyles = {
  Urgent: "bg-rose-100 text-rose-800",
  Elevated: "bg-amber-100 text-amber-800",
  Low: "bg-emerald-100 text-emerald-800",
  Unknown: "bg-slate-100 text-slate-700",
};

const matchStyles = {
  "Good temperature match": "bg-emerald-100 text-emerald-800",
  "Near preferred range": "bg-amber-100 text-amber-800",
  "Outside preferred range": "bg-rose-100 text-rose-800",
  "Temperature needed": "bg-slate-100 text-slate-700",
};

function formatRecordedTime(value) {
  return value ? String(value).replace("T", " ") : "No timestamp";
}

function PanelHeading({ title, description, action, icon = "activity" }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <Icon name={icon} size={19} />
        </span>
        <div className="min-w-0">
          <h3 className="font-bold text-slate-900">{title}</h3>
          {description && <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function AIAlertsPanel({ alerts, loading }) {
  const activeAlerts = alerts.filter((alert) => !alert.is_resolved).slice(0, 4);

  return (
    <Link
      href="/ai-analysis"
      aria-label="View all AI alerts"
      className="group block h-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md sm:p-5"
    >
      <PanelHeading
        title="AI Alerts"
        description="Latest recorded observations that need review."
        icon="alert"
        action={
          <span className="shrink-0 text-xs font-semibold text-teal-700 group-hover:text-teal-900">
            View all →
          </span>
        }
      />

      {loading ? (
        <div className="space-y-3" aria-label="Loading alerts">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-20 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : activeAlerts.length ? (
        <div className="space-y-3 lg:max-h-[360px] lg:overflow-y-auto lg:pr-1">
          {activeAlerts.map((alert) => (
            <article key={alert.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="truncate text-sm font-bold text-slate-900">{alert.alert_type}</h4>
                  <p className="mt-0.5 text-xs text-slate-600">{alert.species}</p>
                </div>
                <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                  Review
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600">
                {alert.probable_cause || "No suggested context recorded."}
              </p>
              <p className="mt-2 text-[10px] text-slate-500">{formatRecordedTime(alert.timestamp)}</p>
            </article>
          ))}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-emerald-200 bg-emerald-50 px-5 py-10 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Icon name="success" size={24} />
          </div>
          <p className="mt-3 text-sm font-semibold text-emerald-900">No active alerts</p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-emerald-700">
            New recorded alerts will appear here for review.
          </p>
        </div>
      )}
    </Link>
  );
}

function FishRecommendationsPanel({ guidance, loading }) {
  return (
    <section className="h-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <PanelHeading
        title="Recommended Fish"
        description="Matched to the latest water temperature and current season."
        icon="fish"
        action={
          <span className="shrink-0 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
            {guidance?.season || "Loading season"}
          </span>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span className="font-semibold text-slate-800">Water temperature</span>
        <span className="ml-auto font-bold text-teal-800">
          {guidance?.temperatureC === null || guidance?.temperatureC === undefined
            ? "No reading"
            : `${Number(guidance.temperatureC).toFixed(1)} °C`}
        </span>
      </div>

      {loading ? (
        <div className="space-y-3" aria-label="Loading recommendations">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {guidance?.recommendations?.map((fish) => (
            <article key={fish.species} className="rounded-lg border border-slate-200 p-3.5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-800">
                  {fish.species.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h4 className="break-words text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">{fish.species}</h4>
                      <p className="mt-0.5 break-words text-xs text-slate-500 [overflow-wrap:anywhere]">{fish.habitat} · {fish.preferredTemperature}</p>
                    </div>
                    <span className={`max-w-full break-words rounded-full px-2 py-1 text-[10px] font-semibold ${matchStyles[fish.match] || matchStyles["Temperature needed"]}`}>
                      {fish.match}
                    </span>
                  </div>
                  <p className="mt-2 break-words text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere]">{fish.note}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <IconNote type="info" className="mt-4 text-xs">
        {guidance?.note || "Recommendations use general temperature guidance only."}
      </IconNote>
    </section>
  );
}

function FishHealthPanel({ analysis, loading, analyzing, species, setSpecies, selectedSymptoms, toggleSymptom, onAnalyze }) {
  return (
    <section className="h-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <PanelHeading
        title="Fish Disease Screening"
        description="Rule-based guidance from water readings and observed symptoms."
        icon="shield"
        action={
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${riskStyles[analysis?.risk] || riskStyles.Unknown}`}>
            {analysis?.risk || "Loading"}
          </span>
        }
      />

      <details className="group rounded-lg border border-slate-200 bg-slate-50">
        <summary className="flex min-h-11 cursor-pointer list-none items-center px-3.5 py-3 text-sm font-semibold text-teal-800">
          Check symptoms and analyze →
        </summary>
        <div className="border-t border-slate-200 p-3.5">
          <label htmlFor="fish-species" className="block text-xs font-semibold text-slate-700">Fish species (optional)</label>
          <input
            id="fish-species"
            value={species}
            onChange={(event) => setSpecies(event.target.value)}
            maxLength={80}
            placeholder="e.g. Tilapia"
            className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          />

          <fieldset className="mt-3">
            <legend className="text-xs font-semibold text-slate-700">Observed symptoms</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {SYMPTOMS.map(([value, label]) => (
                <label key={value} className="flex min-h-11 items-center gap-2 rounded-md px-1 text-xs leading-relaxed text-slate-600">
                  <input
                    type="checkbox"
                    checked={selectedSymptoms.includes(value)}
                    onChange={() => toggleSymptom(value)}
                    className="h-4 w-4 shrink-0 accent-teal-700"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={analyzing}
            className="mt-4 flex min-h-11 w-full items-center justify-center rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {analyzing ? "Analyzing..." : "Analyze fish health"}
          </button>
        </div>
      </details>

      {loading ? (
        <div className="mt-4 h-48 animate-pulse rounded-lg bg-slate-100" aria-label="Loading fish health screening" />
      ) : analysis ? (
        <div className="mt-4 space-y-4">
          <p className="break-words text-sm leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{analysis.summary}</p>

          {analysis.waterRisks.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
              <h4 className="flex items-center gap-2 text-xs font-bold text-rose-900">
                <Icon name="warning" size={16} /> Water warnings
              </h4>
              <ul className="mt-2 space-y-1.5">
                {analysis.waterRisks.map((risk) => (
                  <li key={risk.parameter} className="text-xs leading-relaxed text-rose-800">
                    <strong>{risk.parameter}:</strong> {risk.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.conditions.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Possible conditions</h4>
              <div className="mt-2 space-y-2">
                {analysis.conditions.map((condition) => (
                  <article key={condition.name} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="min-w-0 break-words text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">{condition.name}</h5>
                      <span className="max-w-full break-words rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800">
                        {condition.likelihood}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-xs leading-relaxed text-slate-600 [overflow-wrap:anywhere]">{condition.advice}</p>
                    {condition.signals.length > 0 && (
                      <p className="mt-2 break-words text-[11px] text-slate-500 [overflow-wrap:anywhere]">Signals: {condition.signals.join(", ")}</p>
                    )}
                  </article>
                ))}
              </div>
            </div>
          )}

          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs font-semibold text-teal-700">Recommended next steps</summary>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600">
              {analysis.actions.map((action) => <li key={action}>{action}</li>)}
            </ol>
          </details>
        </div>
      ) : null}

      <IconNote type="warning" className="mt-4 text-xs">
        {analysis?.disclaimer || "Screening results are guidance only and do not replace a fish-health professional."}
      </IconNote>
    </section>
  );
}

export function FishCarePanels() {
  const [guidance, setGuidance] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [species, setSpecies] = useState("");
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const hasCustomAnalysis = useRef(false);

  const load = useCallback(async () => {
    try {
      const [guidanceData, analysisData] = await Promise.all([
        apiRequest("/insights/recommendations"),
        apiRequest("/insights/disease-analysis"),
      ]);
      setGuidance(guidanceData.guidance || null);
      if (!hasCustomAnalysis.current) setAnalysis(analysisData.analysis || null);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load fish-care guidance.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = window.setInterval(load, 30000);
    return () => window.clearInterval(interval);
  }, [load]);

  function toggleSymptom(symptom) {
    setSelectedSymptoms((current) => current.includes(symptom)
      ? current.filter((item) => item !== symptom)
      : [...current, symptom]);
  }

  async function runAnalysis() {
    setAnalyzing(true);
    setError("");
    try {
      const data = await apiRequest("/insights/disease-analysis", {
        method: "POST",
        body: JSON.stringify({ species, symptoms: selectedSymptoms }),
      });
      setAnalysis(data.analysis || null);
      hasCustomAnalysis.current = true;
    } catch (err) {
      setError(err.message || "Unable to analyze fish health.");
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <>
      {error && <Notice type="error">{error}</Notice>}
      <FishRecommendationsPanel guidance={guidance} loading={loading} />
      <FishHealthPanel
        analysis={analysis}
        loading={loading}
        analyzing={analyzing}
        species={species}
        setSpecies={setSpecies}
        selectedSymptoms={selectedSymptoms}
        toggleSymptom={toggleSymptom}
        onAnalyze={runAnalysis}
      />
    </>
  );
}

export default function PondMonitorSection() {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const alertData = await apiRequest("/alerts");
      setAlerts(alertData.alerts || []);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load pond alerts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = window.setInterval(load, 30000);
    return () => window.clearInterval(interval);
  }, [load]);

  return (
    <section className="mt-8">
      <div className="mb-4">
        <h2 className="text-base font-bold text-slate-900">Pond monitoring</h2>
        <p className="mt-1 text-sm text-slate-500">Live camera, alerts, stocking guidance, and fish-health screening.</p>
      </div>

      {error && <Notice type="error">{error}</Notice>}

      <div className="mt-4 grid items-stretch gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)]">
        <LiveCamera />
        <AIAlertsPanel alerts={alerts} loading={loading} />
        <FishCarePanels />
      </div>
    </section>
  );
}
