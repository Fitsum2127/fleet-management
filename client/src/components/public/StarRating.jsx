import { Star } from 'lucide-react';

export default function StarRating({ value, onChange, size = 'h-8 w-8', readOnly = false }) {
  return (
    <div className="flex gap-1" role="radiogroup">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          disabled={readOnly}
          onClick={() => onChange && onChange(n)}
          className="p-0.5 disabled:cursor-default"
          aria-label={`${n}`}
        >
          <Star className={`${size} ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`} />
        </button>
      ))}
    </div>
  );
}