"use client";

import { useEffect, useState } from "react";
import ProtectedPage from "../../components/ProtectedPage";
import PageTitle from "../../components/PageTitle";
import Notice from "../../components/Notice";
import Icon from "../../components/Icon";
import IconNote from "../../components/IconNote";
import { apiRequest } from "../../services/api";

export default function OperatorPage() {
  const [operator, setOperator] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/operators/me").then((data) => setOperator(data.operator)).catch((err) => setError(err.message));
  }, []);

  return (
    <ProtectedPage>
      <PageTitle
        title="Operator profile"
        description="Review the account currently signed in to the pond monitoring console."
      />

      <div className="max-w-2xl space-y-5">
        {error && <Notice type="error">{error}</Notice>}

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="h-2 bg-gradient-to-r from-teal-700 via-teal-500 to-emerald-400" />
          <div className="p-5 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 ring-4 ring-teal-50/50">
                <Icon name="user" size={30} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Signed-in operator</p>
                <h2 className="mt-1 break-words text-2xl font-bold text-slate-900">{operator?.username || "Loading..."}</h2>
              </div>
              <span className="self-start rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold capitalize text-emerald-700 sm:ml-auto sm:self-auto">
                {operator?.role || "—"}
              </span>
            </div>

            <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Icon name="user" size={16} /> Username</dt>
                <dd className="mt-2 break-words font-bold text-slate-900">{operator?.username || "—"}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Icon name="shield" size={16} /> Account role</dt>
                <dd className="mt-2 font-bold capitalize text-slate-900">{operator?.role || "—"}</dd>
              </div>
            </dl>
          </div>
        </section>

        <IconNote type="info">
          Use <strong>Sign out</strong> in the navigation when you finish, especially on a shared computer.
        </IconNote>
      </div>
    </ProtectedPage>
  );
}
