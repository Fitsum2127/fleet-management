import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';

export default function SearchInput({ value, onChange, placeholder, className = '' }) {
  const [local, setLocal] = useState(value || '');

  useEffect(() => setLocal(value || ''), [value]);

  useEffect(() => {
    const id = setTimeout(() => {
      if (local !== (value || '')) onChange(local);
    }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local]);

  return (
    <div className={`relative ${className}`}>
      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
      <input className="input pl-9" value={local} placeholder={placeholder} onChange={(e) => setLocal(e.target.value)} />
    </div>
  );
}