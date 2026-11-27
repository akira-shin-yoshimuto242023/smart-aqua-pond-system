"use client";

import { useCallback, useEffect, useState } from "react";
import ProtectedPage from "../../components/ProtectedPage";
import PageTitle from "../../components/PageTitle";
import Notice from "../../components/Notice";
import Icon from "../../components/Icon";
import IconNote from "../../components/IconNote";
import { apiRequest } from "../../services/api";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function StatusLabel({ status }) {
  const styles = {
    Alive: "bg-emerald-50 text-emerald-700",
    Dead: "bg-red-50 text-red-700",
    Sold: "bg-slate-100 text-slate-700",
  };

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${styles[status] || "bg-slate-100 text-slate-600"}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

function FishRecordCard({ fish, onUpdate, onDelete, saving }) {
  const [status, setStatus] = useState(fish.status);
  const [cause, setCause] = useState(fish.cause_of_death || "");
  const [weight, setWeight] = useState(fish.estimated_weight_grams ?? "");
  const weightId = `fish-weight-${fish.id}`;
  const causeId = `fish-cause-${fish.id}`;
  const statusId = `fish-status-${fish.id}`;

  async function handleUpdate() {
    if (status === "Dead" && !cause.trim()) {
      alert("Please provide the cause of death.");
      return;
    }

    const weightValue = weight === "" ? null : Number(weight);
    if (weightValue !== null && (!Number.isInteger(weightValue) || weightValue < 0)) {
      alert("Weight must be a non-negative whole number.");
      return;
    }

    const success = await onUpdate(fish.id, {
      status,
      cause_of_death: status === "Dead" ? cause.trim() : null,
      estimated_weight_grams: weightValue,
    });

    if (success) setCause(status === "Dead" ? cause.trim() : "");
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm">
            <Icon name="fish" size={21} />
          </span>
          <div className="min-w-0">
            <h3 className="break-words font-bold text-slate-900">{fish.species}</h3>
            <p className="mt-1 text-xs text-slate-500">Record #{fish.id} · Added {formatDate(fish.date_added)}</p>
          </div>
        </div>
        <StatusLabel status={fish.status} />
      </div>

      {fish.date_deceased && (
        <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
          <Icon name="calendar" size={15} /> Date deceased: {formatDate(fish.date_deceased)}
        </p>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <label htmlFor={weightId} className="block text-xs font-semibold text-slate-600">Weight (g)</label>
          <input
            id={weightId}
            type="number"
            min="0"
            step="1"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
            placeholder="Grams"
            className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
          />
        </div>

        <div>
          <label htmlFor={causeId} className="block text-xs font-semibold text-slate-600">Cause of death</label>
          <input
            id={causeId}
            type="text"
            maxLength={255}
            value={cause}
            onChange={(event) => setCause(event.target.value)}
            disabled={status !== "Dead"}
            placeholder={status === "Dead" ? "Required for deceased fish" : "Not applicable"}
            className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100 disabled:bg-slate-100 disabled:text-slate-400"
          />
        </div>

        <div>
          <label htmlFor={statusId} className="block text-xs font-semibold text-slate-600">Change status</label>
          <select
            id={statusId}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
          >
            <option value="Alive">Alive</option>
            <option value="Dead">Dead</option>
            <option value="Sold">Sold</option>
          </select>
        </div>

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={handleUpdate}
            disabled={saving}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
          >
            <Icon name="check" size={17} /> {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={() => onDelete(fish.id)}
            disabled={saving}
            aria-label={`Delete fish record ${fish.id}`}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-red-200 bg-white px-3 text-red-600 transition hover:bg-red-50 disabled:opacity-50"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function FishInventoryPage() {
  const [fish, setFish] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [species, setSpecies] = useState("");
  const [weight, setWeight] = useState("");
  const [status, setStatus] = useState("Alive");
  const [cause, setCause] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [adding, setAdding] = useState(false);

  const loadFish = useCallback(async () => {
    try {
      setError("");
      const data = await apiRequest("/fish");
      setFish(data.fish || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFish();
  }, [loadFish]);

  const aliveCount = fish.filter((item) => item.status === "Alive").length;
  const deadCount = fish.filter((item) => item.status === "Dead").length;
  const soldCount = fish.filter((item) => item.status === "Sold").length;

  async function handleAddFish(event) {
    event.preventDefault();
    const speciesName = species.trim();
    const weightValue = weight === "" ? null : Number(weight);

    if (!speciesName || speciesName.length > 50) {
      setError("Enter a species name of 1 to 50 characters.");
      return;
    }
    if (weightValue !== null && (!Number.isInteger(weightValue) || weightValue < 0)) {
      setError("Weight must be a non-negative whole number of grams.");
      return;
    }
    if (status === "Dead" && !cause.trim()) {
      setError("Enter the cause of death for a dead fish.");
      return;
    }

    setAdding(true);
    setError("");
    setSuccess("");
    try {
      const result = await apiRequest("/fish", {
        method: "POST",
        body: JSON.stringify({
          species: speciesName,
          estimated_weight_grams: weightValue,
          status,
          cause_of_death: status === "Dead" ? cause.trim() : null,
        }),
      });
      setSuccess(`Fish record #${result.fish.id} added successfully.`);
      setSpecies("");
      setWeight("");
      setStatus("Alive");
      setCause("");
      setShowAddForm(false);
      await loadFish();
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function handleUpdateFish(id, changes) {
    setSavingId(id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/fish/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
      setSuccess(`Fish record #${id} updated successfully.`);
      await loadFish();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeleteFish(id) {
    const confirmed = window.confirm(`Are you sure you want to delete fish record #${id}? This action cannot be undone.`);
    if (!confirmed) return;

    setSavingId(id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/fish/${id}`, { method: "DELETE" });
      setSuccess(`Fish record #${id} deleted successfully.`);
      await loadFish();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <ProtectedPage>
      <PageTitle
        title="Fish inventory"
        description="Manage individual fish records and monitor their recorded status."
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={() => {
                setShowAddForm((current) => !current);
                setError("");
                setSuccess("");
              }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
            >
              <Icon name={showAddForm ? "close" : "plus"} size={17} /> {showAddForm ? "Close form" : "Add fish record"}
            </button>
            <button
              type="button"
              onClick={loadFish}
              disabled={loading}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <Icon name="refresh" size={17} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
        }
      />

      <div className="space-y-5">
        {error && <Notice type="error">{error}</Notice>}
        {success && <Notice type="success">{success}</Notice>}

        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {[
            ["Alive", aliveCount, "text-emerald-700", "success"],
            ["Dead", deadCount, "text-red-600", "alert"],
            ["Sold", soldCount, "text-slate-700", "records"],
          ].map(([label, count, color, icon]) => (
            <section key={label} className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
                <span className="hidden h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-slate-500 sm:flex">
                  <Icon name={icon} size={18} />
                </span>
              </div>
              <p className={`mt-2 text-2xl font-bold tracking-tight sm:mt-3 sm:text-3xl ${color}`}>{count}</p>
            </section>
          ))}
        </div>

        {showAddForm && (
          <section className="rounded-2xl border border-teal-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Icon name="plus" size={19} />
              </span>
              <div>
                <h2 className="font-bold text-slate-900">Add fish record</h2>
                <p className="mt-0.5 text-xs text-slate-500">Enter the fish details to save a new inventory record.</p>
              </div>
            </div>

            <form onSubmit={handleAddFish} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="new-fish-species" className="block text-xs font-semibold text-slate-600">Species</label>
                  <input
                    id="new-fish-species"
                    type="text"
                    required
                    maxLength={50}
                    value={species}
                    onChange={(event) => setSpecies(event.target.value)}
                    placeholder="e.g. Tilapia"
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  />
                </div>
                <div>
                  <label htmlFor="new-fish-weight" className="block text-xs font-semibold text-slate-600">Estimated weight (g)</label>
                  <input
                    id="new-fish-weight"
                    type="number"
                    min="0"
                    step="1"
                    value={weight}
                    onChange={(event) => setWeight(event.target.value)}
                    placeholder="Optional"
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  />
                </div>
                <div>
                  <label htmlFor="new-fish-status" className="block text-xs font-semibold text-slate-600">Status</label>
                  <select
                    id="new-fish-status"
                    value={status}
                    onChange={(event) => setStatus(event.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                  >
                    <option value="Alive">Alive</option>
                    <option value="Dead">Dead</option>
                    <option value="Sold">Sold</option>
                  </select>
                </div>
                {status === "Dead" && (
                  <div>
                    <label htmlFor="new-fish-cause" className="block text-xs font-semibold text-slate-600">Cause of death</label>
                    <input
                      id="new-fish-cause"
                      type="text"
                      required
                      maxLength={255}
                      value={cause}
                      onChange={(event) => setCause(event.target.value)}
                      placeholder="Required for deceased fish"
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={adding}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-50 sm:flex-none"
                >
                  <Icon name="check" size={17} /> {adding ? "Saving..." : "Save fish record"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Icon name="fish" size={19} />
            </span>
            <div>
              <h2 className="font-bold text-slate-900">Fish records</h2>
              <p className="mt-0.5 text-xs text-slate-500">{fish.length} record{fish.length !== 1 ? "s" : ""} retrieved from the database.</p>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3" aria-label="Loading fish records">
              {[0, 1, 2].map((item) => <div key={item} className="h-40 animate-pulse rounded-2xl bg-slate-100" />)}
            </div>
          ) : fish.length === 0 ? (
            <IconNote type="info">No fish records found. Add a record to get started.</IconNote>
          ) : (
            <div className="space-y-4">
              {fish.map((item) => (
                <FishRecordCard
                  key={item.id}
                  fish={item}
                  onUpdate={handleUpdateFish}
                  onDelete={handleDeleteFish}
                  saving={savingId === item.id}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </ProtectedPage>
  );
}
