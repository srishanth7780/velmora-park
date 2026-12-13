import React from 'react';

export function LoadingSpinner({ label = 'Loading Velmora Park...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
      <p className="text-xs font-medium tracking-wide text-slate-400">{label}</p>
    </div>
  );
}
