import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Copy, Check, ShieldCheck } from 'lucide-react';
import { api } from '../../api/endpoints.js';
import { formatInr } from '../../utils/currency.js';

export function TicketCard({ ticket, orderId, orderNumber, event, onNotify }) {
  const [qrUrl, setQrUrl] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (ticket?.qrPayload) {
      QRCode.toDataURL(ticket.qrPayload, {
        width: 180,
        margin: 1,
        color: { dark: '#050914', light: '#ffffff' },
      })
        .then((url) => {
          if (active) setQrUrl(url);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [ticket?.qrPayload]);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const blob = await api.downloadTicketPdf(orderId, ticket._id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Velmora-Ticket-${ticket.seatKey}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify?.(`Downloaded PDF e-ticket for ${ticket.seatKey}`, 'success');
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'PDF download failed.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyPayload = async () => {
    try {
      await navigator.clipboard.writeText(ticket.qrPayload);
      setCopied(true);
      onNotify?.('HMAC QR payload copied for Gate Staff Scanner test.', 'info');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.('Clipboard copy unavailable.', 'error');
    }
  };

  const statusStyles = {
    valid: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    used: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
    voided: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  };

  return (
    <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#081024] p-4 sm:flex-row sm:items-center">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xs font-bold tracking-wider text-cyan-400 uppercase">
            {ticket.ticketCode}
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
              statusStyles[ticket.status] || statusStyles.valid
            }`}
          >
            {ticket.status}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
            <ShieldCheck className="h-3 w-3 text-cyan-400" />
            HMAC-SHA256 Signed
          </span>
        </div>

        <h4 className="font-display text-base font-bold text-white">
          {event?.title || 'Velmora City v Greenhaven'}
        </h4>

        <div className="flex flex-wrap gap-3 text-xs">
          <div className="rounded-lg bg-slate-900 px-2.5 py-1">
            <span className="text-slate-400">SEC </span>
            <strong className="text-yellow-400">{ticket.sectionCode}</strong>
          </div>
          <div className="rounded-lg bg-slate-900 px-2.5 py-1">
            <span className="text-slate-400">ROW </span>
            <strong className="text-yellow-400">{ticket.row}</strong>
          </div>
          <div className="rounded-lg bg-slate-900 px-2.5 py-1">
            <span className="text-slate-400">SEAT </span>
            <strong className="text-yellow-400">{ticket.seatNumber}</strong>
          </div>
          <div className="rounded-lg bg-slate-900 px-2.5 py-1">
            <span className="text-slate-400">TIER </span>
            <strong className="text-cyan-300">{ticket.tier}</strong>
          </div>
        </div>

        <p className="text-[11px] text-slate-400">
          Order {orderNumber} · Paid {formatInr(ticket.price)} INR
          {ticket.scannedAt ? ` · Checked in at ${ticket.gateName}` : ''}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/40 hover:bg-cyan-500/25 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? 'Preparing PDF...' : 'Download PDF E-Ticket'}
          </button>
          <button
            type="button"
            onClick={handleCopyPayload}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-400/50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'QR Copied' : 'Copy QR Payload'}
          </button>
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-center">
        <div className={`rounded-xl bg-white p-2 ${ticket.status === 'voided' ? 'opacity-35 grayscale' : ''}`}>
          {qrUrl ? (
            <img src={qrUrl} alt={`QR for ${ticket.seatKey}`} className="h-28 w-28" />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center text-xs text-slate-500">QR</div>
          )}
        </div>
        <span className="mt-1.5 font-mono text-[10px] text-slate-400">{ticket.seatKey}</span>
      </div>
    </div>
  );
}
