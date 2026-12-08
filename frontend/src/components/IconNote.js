import Icon from "./Icon";

const tones = {
  info: { container: "border-sky-200 bg-sky-50 text-sky-900", icon: "text-sky-700", name: "info" },
  warning: { container: "border-amber-200 bg-amber-50 text-amber-900", icon: "text-amber-700", name: "warning" },
  error: { container: "border-rose-200 bg-rose-50 text-rose-900", icon: "text-rose-700", name: "error" },
  success: { container: "border-emerald-200 bg-emerald-50 text-emerald-900", icon: "text-emerald-700", name: "success" },
};

export default function IconNote({ children, type = "info", className = "" }) {
  const tone = tones[type] || tones.info;

  return (
    <div role="note" className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm leading-relaxed ${tone.container} ${className}`}>
      <Icon name={tone.name} size={18} className={`mt-0.5 ${tone.icon}`} />
      <div className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}
