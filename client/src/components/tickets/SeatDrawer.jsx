import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Clock, Trash2, PlusCircle, ArrowRight, Armchair } from 'lucide-react';
import { useHolds, formatCountdown } from '../../context/HoldContext.jsx';
import { formatInr } from '../../utils/currency.js';

export function SeatDrawer({ onSeatsReleased, onNotify }) {
  const navigate = useNavigate();
  const { holds, remainingSeconds, drawerOpen, setDrawerOpen, extendHold, releaseHold } = useHolds();
  const [busyId, setBusyId] = useState(null);

  if (!drawerOpen) return null;

  const handleExtend = async (holdId) => {
    setBusyId(holdId);
    try {
      await extendHold(holdId, 3);
      onNotify?.('Seat hold extended by 3 minutes.', 'success');
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Unable to extend hold.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRelease = async (holdId) => {
    setBusyId(holdId);
    try {
      await releaseHold(holdId);
      onSeatsReleased?.();
      onNotify?.('Seats released back to stadium availability.', 'info');
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Unable to release hold.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <aside className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#070d1d] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Your Reserved Seats</h2>
            <p className="text-xs text-slate-400">
              Atomic 10-minute stadium lock synced with server clock
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {holds.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center">
              <Armchair className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-3 text-sm font-semibold text-slate-300">No active seat holds</p>
              <p className="mt-1 text-xs text-slate-500">
                Click any glowing cyan stand in the 3D stadium, inspect a seat in 360° POV, and lock it for 10 minutes.
              </p>
            </div>
          ) : (
            holds.map((hold) => {
              const subtotal = hold.totalAmount || 0;
              const fee = Number((subtotal * 0.08).toFixed(2));
              const total = Number((subtotal + fee).toFixed(2));

              return (
                <div
                  key={hold._id}
                  className="rounded-2xl border border-cyan-500/30 bg-[#0b1328] p-4 shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-cyan-300">
                      {hold.eventId?.title || 'Velmora City v Greenhaven'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                      <Clock className="h-3 w-3" />
                      {formatCountdown(remainingSeconds)}
                    </span>
                  </div>

                  <ul className="mt-3 space-y-2">
                    {(hold.seatIds || []).map((seat) => (
                      <li
                        key={seat._id || seat}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-display font-bold text-white">
                            Section {seat.sectionCode} · Row {seat.row} · Seat {seat.seatNumber}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {seat.tier} Tier · Sightline {seat.sightlineScore}/100
                          </p>
                        </div>
                        <span className="font-display font-bold text-yellow-400">
                          {formatInr(seat.price)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 space-y-1 border-t border-slate-800 pt-3 text-xs text-slate-300">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatInr(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Box-Office Fee (8%)</span>
                      <span>{formatInr(fee)}</span>
                    </div>
                    <div className="flex justify-between font-display text-sm font-bold text-white">
                      <span>Total</span>
                      <span className="text-yellow-400">{formatInr(total)} INR</span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === hold._id || hold.extensionsUsed >= 2}
                      onClick={() => handleExtend(hold._id)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400 disabled:opacity-40"
                    >
                      <PlusCircle className="h-3.5 w-3.5 text-cyan-400" />
                      +3 Min ({2 - (hold.extensionsUsed || 0)} left)
                    </button>
                    <button
                      type="button"
                      disabled={busyId === hold._id}
                      onClick={() => handleRelease(hold._id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Release
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      navigate('/tickets');
                    }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-yellow-400 py-2.5 font-display text-xs font-extrabold tracking-wider text-slate-950 uppercase transition hover:bg-yellow-300 gold-glow"
                  >
                    Proceed to Atomic Checkout
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
