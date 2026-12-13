import React from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export function ToastBanner({ toast, onDismiss }) {
  if (!toast) return null;

  const styles = {
    success: 'border-emerald-500/50 bg-emerald-950/95 text-emerald-100',
    error: 'border-rose-500/50 bg-rose-950/95 text-rose-100',
    info: 'border-cyan-500/50 bg-[#07162b]/95 text-cyan-100',
  };

  const Icon = toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertTriangle : Info;

  return (
    <div className="fixed right-4 top-20 z-50 max-w-sm">
      <div
        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-md ${
          styles[toast.type] || styles.info
        }`}
      >
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="flex-1 leading-relaxed">{toast.message}</p>
        <button type="button" onClick={onDismiss} className="opacity-70 hover:opacity-100">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
