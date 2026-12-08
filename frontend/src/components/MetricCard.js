import Link from "next/link";
import Icon from "./Icon";

export default function MetricCard({ label, value, unit, note, icon = "activity", href }) {
  return (
    <Link
      href={href}
      aria-label={`View ${label} records`}
      className="group block h-full rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-xs font-medium leading-snug text-slate-600 sm:text-sm">{label}</p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 sm:h-9 sm:w-9">
          <Icon name={icon} size={17} />
        </span>
      </div>
      <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:mt-3 sm:text-3xl">
        {value ?? "—"} <span className="text-xs font-medium text-slate-500 sm:text-sm">{unit}</span>
      </p>
      {note && (
        <p className="mt-2 flex items-start gap-1.5 break-words text-[11px] leading-relaxed text-slate-500 sm:mt-3 sm:text-xs [overflow-wrap:anywhere]">
          <Icon name="info" size={13} className="mt-0.5 shrink-0 text-slate-400" />
          {note}
        </p>
      )}
    </Link>
  );
}
