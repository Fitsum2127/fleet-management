import { useState } from 'react';
import api from '../api';

export default function Gate() {
  const [token, setToken] = useState('');
  const [result, setResult] = useState(null);

  const verify = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/trips/verify', { token });
      setResult(data);
    } catch (err) {
      setResult({ valid: false, message: err.response?.data?.message || 'Error' });
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <div className="eyebrow">Security</div>
        <h1 className="h-title mt-2 text-3xl">Gate Pass Verification</h1>
      </div>

      <form onSubmit={verify} className="card space-y-3 border-t-4 border-t-accent p-4">
        <input className="input !py-3 font-mono" placeholder="Type or paste the gate pass code"
          value={token} onChange={(e) => setToken(e.target.value)} />
        <button className="btn-primary w-full !py-3">Verify</button>
      </form>

      {result && (
        <div className={`rounded-sm border-l-4 p-4 ${result.valid ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-red-600 bg-red-50 text-red-700'}`}>
          {result.valid ? (
            <div className="space-y-1">
              <div className="text-lg font-extrabold uppercase">✅ Valid — allow departure</div>
              <div>Vehicle: <b>{result.trip.plate_number}</b></div>
              <div>Driver: <b>{result.trip.driver_name}</b></div>
              <div>Destination: {result.trip.destination}</div>
              <div>Requested by: {result.trip.requester} ({result.trip.department})</div>
            </div>
          ) : (
            <div className="text-lg font-extrabold uppercase">❌ {result.message}</div>
          )}
        </div>
      )}
    </div>
  );
}