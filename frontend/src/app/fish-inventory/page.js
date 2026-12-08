"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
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

function FishRecordRow({ fish, onUpdate, onDelete, saving }) {
  const [status, setStatus] = useState(fish.status);
  const [weight, setWeight] = useState(fish.estimated_weight_grams ?? "");
  const weightId = `fish-weight-${fish.id}`;
  const statusId = `fish-status-${fish.id}`;

  useEffect(() => {
    setStatus(fish.status);
    setWeight(fish.estimated_weight_grams ?? "");
  }, [fish.status, fish.estimated_weight_grams]);

  async function handleStatusChange(event) {
    const nextStatus = event.target.value;
    setStatus(nextStatus);
    const success = await onUpdate(fish.id, {
      status: nextStatus,
      estimated_weight_grams: fish.estimated_weight_grams,
    });
    if (!success) setStatus(fish.status);
  }

  async function handleWeightSave() {
    const weightValue = weight === "" ? null : Number(weight);
    if (weightValue !== null && (!Number.isInteger(weightValue) || weightValue < 0)) {
      alert("Weight must be a non-negative whole number.");
      setWeight(fish.estimated_weight_grams ?? "");
      return;
    }
    if (weightValue === fish.estimated_weight_grams) return;

    const success = await onUpdate(fish.id, {
      status: fish.status,
      estimated_weight_grams: weightValue,
    });
    if (!success) setWeight(fish.estimated_weight_grams ?? "");
  }

  return (
    <tr className="grid grid-cols-1 gap-x-3 rounded-xl border border-slate-200 bg-white p-2.5 align-top transition hover:bg-slate-50/70 min-[360px]:grid-cols-2 min-[360px]:p-3 md:table-row md:rounded-none md:border-0 md:p-0">
      <td className="col-span-1 block px-0 py-2 min-[360px]:col-span-2 md:col-span-1 md:table-cell md:p-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <Icon name="fish" size={19} />
          </span>
          <div className="min-w-0">
            <p className="break-words font-bold text-slate-900">{fish.species}</p>
            <p className="mt-1 text-xs text-slate-500">Record #{fish.id}</p>
            <p className="mt-0.5 text-xs text-slate-500">Added {formatDate(fish.date_added)}</p>
          </div>
        </div>
      </td>
      <td
        data-label="Category"
        className="col-span-1 block px-0 py-2 before:mb-1 before:block before:text-[10px] before:font-semibold before:uppercase before:tracking-wide before:text-slate-400 before:content-[attr(data-label)] min-[360px]:col-span-2 md:col-span-1 md:table-cell md:p-3 md:before:hidden"
      >
        <span className="inline-flex max-w-full break-words rounded-full bg-teal-50 px-2.5 py-1 text-left text-xs font-semibold text-teal-800">
          {fish.category || fish.species}
        </span>
      </td>
      <td
        data-label="Status"
        className="col-span-1 block min-w-0 px-0 py-2 before:mb-1 before:block before:text-[10px] before:font-semibold before:uppercase before:tracking-wide before:text-slate-400 before:content-[attr(data-label)] md:table-cell md:p-3 md:before:hidden"
      >
        <label htmlFor={statusId} className="sr-only">Status for fish record {fish.id}</label>
        <select
          id={statusId}
          value={status}
          onChange={handleStatusChange}
          disabled={saving}
          className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:opacity-50 md:min-w-[120px]"
        >
          <option value="Alive">Alive</option>
          <option value="Dead">Dead</option>
          <option value="Sold">Sold</option>
        </select>
      </td>
      <td
        data-label="Weight (g)"
        className="col-span-1 block min-w-0 px-0 py-2 before:mb-1 before:block before:text-[10px] before:font-semibold before:uppercase before:tracking-wide before:text-slate-400 before:content-[attr(data-label)] md:table-cell md:p-3 md:before:hidden"
      >
        <label htmlFor={weightId} className="sr-only">Weight for fish record {fish.id}</label>
        <input
          id={weightId}
          type="number"
          min="0"
          step="1"
          value={weight}
          onChange={(event) => setWeight(event.target.value)}
          onBlur={handleWeightSave}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
          disabled={saving}
          placeholder="—"
          className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:opacity-50 md:min-w-[100px]"
        />
      </td>
      <td
        data-label="Cause of death (AI)"
        className="col-span-1 block min-w-0 px-0 py-2 before:mb-1 before:block before:text-[10px] before:font-semibold before:uppercase before:tracking-wide before:text-slate-400 before:content-[attr(data-label)] min-[360px]:col-span-2 md:col-span-1 md:table-cell md:p-3 md:before:hidden"
      >
        {status === "Dead" ? (
          <div className="min-w-0 break-words [overflow-wrap:anywhere]">
            <span className="inline-flex rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700">AI</span>
            <p className="mt-1.5 break-words text-sm text-slate-700 [overflow-wrap:anywhere]">{fish.cause_of_death || "Awaiting AI analysis"}</p>
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        )}
        {fish.date_deceased && (
          <p className="mt-1.5 text-[11px] text-slate-500">Deceased {formatDate(fish.date_deceased)}</p>
        )}
      </td>
      <td className="col-span-1 flex items-center justify-end px-0 pt-1 min-[360px]:col-span-2 md:col-span-1 md:table-cell md:p-3">
        <button
          type="button"
          onClick={() => onDelete(fish.id)}
          disabled={saving}
          aria-label={`Delete fish record ${fish.id}`}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 text-red-600 transition hover:bg-red-50 disabled:opacity-50"
        >
          <Icon name="close" size={16} />
        </button>
      </td>
    </tr>
  );
}

export default function FishInventoryPage() {
  const [fish, setFish] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [species, setSpecies] = useState("");
  const [weight, setWeight] = useState("");
  const [status, setStatus] = useState("Alive");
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
  const categories = useMemo(() => [
    "All",
    ...Array.from(new Set(fish.map((item) => item.category || item.species))).sort((a, b) => a.localeCompare(b)),
  ], [fish]);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleFish = fish.filter((item) => {
    const category = item.category || item.species;
    const matchesCategory = selectedCategory === "All" || category === selectedCategory;
    const searchableText = `${item.species} ${category} ${item.status} record #${item.id} #${item.id}`.toLowerCase();
    return matchesCategory && (!normalizedQuery || searchableText.includes(normalizedQuery));
  });
  const groupedFish = visibleFish.reduce((groups, item) => {
    const category = item.category || item.species;
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(item);
    return groups;
  }, new Map());

  useEffect(() => {
    if (selectedCategory !== "All" && !categories.includes(selectedCategory)) {
      setSelectedCategory("All");
    }
  }, [categories, selectedCategory]);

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
        }),
      });
      setSuccess(`Fish record #${result.fish.id} added successfully.`);
      setSelectedCategory("All");
      setSearchQuery("");
      setSpecies("");
      setWeight("");
      setStatus("Alive");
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
        description="Manage individual fish records, grouped by category, and monitor their recorded status."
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

        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3 sm:gap-4">
          {[
            ["Alive", aliveCount, "text-emerald-700", "success"],
            ["Dead", deadCount, "text-red-600", "alert"],
            ["Sold", soldCount, "text-slate-700", "records"],
          ].map(([label, count, color, icon]) => (
            <section key={label} className="rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-slate-500 sm:text-sm">{label}</p>
                <span className="hidden h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-slate-500 sm:flex">
                  <Icon name={icon} size={18} />
                </span>
              </div>
              <p className={`mt-2 text-xl font-bold tracking-tight sm:mt-3 sm:text-3xl ${color}`}>{count}</p>
            </section>
          ))}
        </div>

        {showAddForm && (
          <section className="rounded-2xl border border-teal-200 bg-white p-3 shadow-sm sm:p-5">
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
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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

        <section className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Icon name="fish" size={19} />
            </span>
            <div>
              <h2 className="font-bold text-slate-900">Fish records</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {visibleFish.length} record{visibleFish.length !== 1 ? "s" : ""} shown. Status and weight save automatically.
              </p>
            </div>
          </div>

          <div className="mb-4 grid gap-3 sm:grid-cols-[220px_minmax(0,1fr)]">
            <div>
              <label htmlFor="fish-category-filter" className="sr-only">Filter fish records by category</label>
              <select
                id="fish-category-filter"
                value={selectedCategory}
                onChange={(event) => setSelectedCategory(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
              >
                {categories.map((category) => {
                  const count = category === "All"
                    ? fish.length
                    : fish.filter((item) => (item.category || item.species) === category).length;
                  return (
                    <option key={category} value={category}>
                      {category} ({count})
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label htmlFor="fish-search" className="sr-only">Search fish records</label>
              <input
                id="fish-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search species, category, status, or record #"
                autoComplete="off"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-100"
              />
            </div>
          </div>

          {loading ? (
            <div className="space-y-3" aria-label="Loading fish records">
              {[0, 1, 2].map((item) => <div key={item} className="h-40 animate-pulse rounded-2xl bg-slate-100" />)}
            </div>
          ) : visibleFish.length === 0 ? (
            <IconNote type="info">
              {fish.length ? "No fish records match the current category and search." : "No fish records found. Add a record to get started."}
            </IconNote>
          ) : (
            <div className="md:overflow-x-auto md:rounded-xl md:border md:border-slate-200">
              <table className="block w-full text-left text-sm md:table">
                <thead className="hidden bg-slate-50 text-xs uppercase tracking-wide text-slate-500 md:table-header-group">
                  <tr>
                    <th scope="col" className="p-3">Fish</th>
                    <th scope="col" className="p-3">Category</th>
                    <th scope="col" className="p-3">Status</th>
                    <th scope="col" className="p-3">Weight (g)</th>
                    <th scope="col" className="p-3">Cause of death (AI)</th>
                    <th scope="col" className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="space-y-3 md:table-row-group md:divide-y md:divide-slate-100 md:space-y-0">
                  {Array.from(groupedFish.entries()).map(([category, records]) => (
                    <Fragment key={category}>
                      <tr className="block overflow-hidden rounded-xl bg-teal-50/70 md:table-row">
                        <td colSpan={6} className="block px-3 py-2 text-xs font-bold uppercase tracking-wide text-teal-800 md:table-cell">
                          <span className="flex items-center justify-between gap-3">
                            <span className="min-w-0 break-words">{category}</span>
                            <span className="shrink-0 font-semibold normal-case tracking-normal text-teal-600">
                              {records.length} record{records.length !== 1 ? "s" : ""}
                            </span>
                          </span>
                        </td>
                      </tr>
                      {records.map((item) => (
                        <FishRecordRow
                          key={item.id}
                          fish={item}
                          onUpdate={handleUpdateFish}
                          onDelete={handleDeleteFish}
                          saving={savingId === item.id}
                        />
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </ProtectedPage>
  );
}
