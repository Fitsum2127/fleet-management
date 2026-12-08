export default function ScoreRing({ score, size = 140, caption }) {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = s >= 80 ? '#059669' : s >= 60 ? '#D97706' : '#DC2626';

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-200 dark:stroke-slate-700" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - s / 100)}
        />
      </svg>
      <div className="absolute text-center">
        <p className={`font-bold ${size >= 120 ? 'text-4xl' : 'text-xl'}`} style={{ color }}>
          {Math.round(s)}
        </p>
        {caption && <p className="text-xs text-slate-500 dark:text-slate-400">{caption}</p>}
      </div>
    </div>
  );
}