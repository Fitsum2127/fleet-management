export default function ChartCard({ title, children, className = '' }) {
  return (
    <div className={`card p-5 ${className}`}>
      <h3 className="mb-4 font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
      {children}
    </div>
  );
}