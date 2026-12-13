import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  CreditCard,
  ShieldCheck,
  RotateCcw,
  Ticket,
  Compass,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import { api } from '../api/endpoints.js';
import { useHolds, formatCountdown } from '../context/HoldContext.jsx';
import { TicketCard } from '../components/tickets/TicketCard.jsx';
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx';
import { formatInr } from '../utils/currency.js';

export function CheckoutTicketsPage({ onNotify, onInventoryChanged }) {
  const { holds, remainingSeconds, syncHolds, releaseHold } = useHolds();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkingOutHoldId, setCheckingOutHoldId] = useState(null);
  const [refundingOrderId, setRefundingOrderId] = useState(null);
  const [cardBrand, setCardBrand] = useState('Visa');
  const [cardLast4, setCardLast4] = useState('4242');
  const [lastIdempotencyInfo, setLastIdempotencyInfo] = useState(null);

  const loadOrders = useCallback(async () => {
    try {
      const res = await api.listOrders();
      setOrders(res.data?.orders || []);
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Unable to load your orders.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadOrders();
    syncHolds();
  }, [loadOrders, syncHolds]);

  const handleCheckout = async (hold) => {
    setCheckingOutHoldId(hold._id);
    const idempotencyKey = `web-chk-${hold._id}-${Date.now()}`;
    try {
      const res = await api.checkoutOrder(
        {
          holdId: hold._id,
          paymentMethod: { brand: cardBrand, last4: cardLast4.replace(/\D/g, '').slice(0, 4) || '4242' },
        },
        idempotencyKey
      );
      setLastIdempotencyInfo({
        orderNumber: res.data.order.orderNumber,
        idempotencyKey,
        ticketCount: res.data.tickets?.length || 0,
      });
      onNotify?.(
        `Order ${res.data.order.orderNumber} confirmed! Signed QR e-tickets are ready below.`,
        'success'
      );
      await Promise.all([loadOrders(), syncHolds()]);
      onInventoryChanged?.();
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Checkout failed.', 'error');
    } finally {
      setCheckingOutHoldId(null);
    }
  };

  const handleRefund = async (orderId) => {
    setRefundingOrderId(orderId);
    try {
      const res = await api.refundOrder(orderId, 'Self-service fan cancellation via portal');
      onNotify?.(
        `Order ${res.data.order.orderNumber} refunded atomically. Seats returned to stadium map.`,
        'info'
      );
      await loadOrders();
      onInventoryChanged?.();
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Refund failed.', 'error');
    } finally {
      setRefundingOrderId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-widest text-cyan-400 uppercase">
            Atomic Checkout & Digital Wallet
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            Checkout & My E-Tickets
          </h1>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
        >
          <Compass className="h-4 w-4" />
          Back to 3D Stadium
        </Link>
      </div>

      {/* Active Seat Holds Ready for Idempotent Checkout */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            Active Seat Reservations ({holds.length})
          </h2>
          {holds.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
              <Clock className="h-3.5 w-3.5" />
              Expires in {formatCountdown(remainingSeconds)}
            </span>
          )}
        </div>

        {lastIdempotencyInfo && (
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/40 p-4 text-xs text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold text-white">
                Atomic Transaction Committed — Order {lastIdempotencyInfo.orderNumber}
              </p>
              <p className="mt-0.5 text-emerald-200/80">
                Issued {lastIdempotencyInfo.ticketCount} HMAC-SHA256 signed QR ticket(s) with{' '}
                <code className="rounded bg-emerald-900/80 px-1.5 py-0.5">
                  Idempotency-Key: {lastIdempotencyInfo.idempotencyKey}
                </code>
              </p>
            </div>
          </div>
        )}

        {holds.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#081024] p-6 text-sm text-slate-400">
            No active seat holds in your cart right now.{' '}
            <Link to="/" className="font-semibold text-cyan-300 underline">
              Explore Velmora Park in 3D
            </Link>{' '}
            to lock seats for 10 minutes.
          </div>
        ) : (
          holds.map((hold) => {
            const subtotal = hold.totalAmount || 0;
            const serviceFee = Number((subtotal * 0.08).toFixed(2));
            const total = Number((subtotal + serviceFee).toFixed(2));

            return (
              <div
                key={hold._id}
                className="grid gap-6 rounded-2xl border border-cyan-500/35 bg-[#091229] p-5 lg:grid-cols-3"
              >
                <div className="space-y-3 lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-white">
                      {hold.eventId?.title || 'Velmora City v Greenhaven'}
                    </h3>
                    <button
                      type="button"
                      onClick={async () => {
                        await releaseHold(hold._id);
                        onInventoryChanged?.();
                        onNotify?.('Hold released.', 'info');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Release Hold
                    </button>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {(hold.seatIds || []).map((seat) => (
                      <div
                        key={seat._id || seat}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#050914] px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-display font-bold text-white">
                            {seat.sectionCode} ROW {seat.row} · SEAT {seat.seatNumber}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {seat.sectionName || `${seat.tier} Tier`}
                          </p>
                        </div>
                        <span className="font-display font-bold text-yellow-400">{formatInr(seat.price)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Payment & Idempotent Checkout Box */}
                <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#050914] p-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                      <CreditCard className="h-4 w-4" />
                      Payment Method (Demo Gateway)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={cardBrand}
                        onChange={(e) => setCardBrand(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none focus:border-cyan-400"
                      >
                        <option value="Visa">Visa</option>
                        <option value="Mastercard">Mastercard</option>
                        <option value="Amex">Amex</option>
                        <option value="ApplePay">ApplePay</option>
                      </select>
                      <input
                        type="text"
                        maxLength={4}
                        value={cardLast4}
                        onChange={(e) => setCardLast4(e.target.value)}
                        placeholder="Last 4"
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none focus:border-cyan-400"
                      />
                    </div>

                    <div className="space-y-1 border-t border-slate-800 pt-3 text-xs">
                      <div className="flex justify-between text-slate-300">
                        <span>Seats Subtotal</span>
                        <span>{formatInr(subtotal)}</span>
                      </div>
                      <div className="flex justify-between text-slate-400">
                        <span>Box-Office Fee (8%)</span>
                        <span>{formatInr(serviceFee)}</span>
                      </div>
                      <div className="flex justify-between font-display text-base font-bold text-white pt-1">
                        <span>Total Due</span>
                        <span className="text-yellow-400">{formatInr(total)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      disabled={checkingOutHoldId === hold._id}
                      onClick={() => handleCheckout(hold)}
                      className="w-full rounded-xl bg-yellow-400 py-2.5 font-display text-xs font-extrabold tracking-wider text-slate-950 uppercase transition hover:bg-yellow-300 disabled:opacity-50 gold-glow"
                    >
                      {checkingOutHoldId === hold._id
                        ? 'Committing ACID Order...'
                        : `Complete Checkout · ${formatInr(total)}`}
                    </button>
                    <p className="flex items-center justify-center gap-1 text-[10px] text-slate-400">
                      <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
                      Protected by Idempotency-Key & ACID MongoDB Transaction
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Orders & Interactive QR E-Tickets */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Ticket className="h-5 w-5 text-cyan-400" />
          <h2 className="font-display text-lg font-bold text-white">
            My Orders & Signed QR E-Tickets ({orders.length})
          </h2>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading your e-tickets..." />
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#081024] p-8 text-center text-sm text-slate-400">
            No completed orders yet.
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map((order) => (
              <div
                key={order._id}
                className="rounded-2xl border border-slate-800 bg-[#070d1d] p-5 shadow-lg"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        Order {order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          order.status === 'confirmed'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {new Date(order.createdAt).toLocaleString()} · {order.paymentMethod?.brand} ••••{' '}
                      {order.paymentMethod?.last4} · Total{' '}
                      <strong className="text-yellow-400">{formatInr(order.totalAmount)} INR</strong>
                    </p>
                  </div>

                  {order.status === 'confirmed' && (
                    <button
                      type="button"
                      disabled={refundingOrderId === order._id}
                      onClick={() => handleRefund(order._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {refundingOrderId === order._id ? 'Refunding...' : 'Refund & Release Seats'}
                    </button>
                  )}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  {(order.ticketIds || []).map((ticket) => (
                    <TicketCard
                      key={ticket._id}
                      ticket={ticket}
                      orderId={order._id}
                      orderNumber={order.orderNumber}
                      event={order.eventId}
                      onNotify={onNotify}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
