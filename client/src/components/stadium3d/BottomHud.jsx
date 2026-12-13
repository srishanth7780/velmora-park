import React from 'react';
import {
  ChevronLeft,
  Clock,
  Eye,
  Filter,
  ShoppingBag,
  Sparkles,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { formatCountdown } from '../../context/HoldContext.jsx';
import { formatInr } from '../../utils/currency.js';

export function BottomHud({
  mode,
  tiers = [],
  highlightedTier,
  onToggleTier,
  activeSection,
  activePov,
  filters,
  onChangeFilters,
  selectedSeatIds,
  onBackToBowl,
  onBackToSection,
  onQuickJumpSection,
  onQuickShowcaseSeat,
  onHoldActiveSeat,
  onOpenDrawer,
  onBuyNow,
  totalHeldSeats,
  remainingSeconds,
  isBusy,
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 p-3 sm:p-5">
      <div className="pointer-events-auto mx-auto max-w-6xl rounded-2xl border border-slate-700/70 bg-[#070d1d]/92 px-4 py-3 shadow-2xl backdrop-blur-xl">
        {/* MODE 1: FULL 3D BOWL OVERVIEW */}
        {mode === 'bowl' && (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                <Compass className="h-3.5 w-3.5 text-cyan-400" />
                Select Tier or Click Stand
              </span>
              {tiers.map((tier) => {
                const active = highlightedTier === tier.tier;
                return (
                  <button
                    key={tier.tier}
                    type="button"
                    onClick={() => onToggleTier(active ? null : tier.tier)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-white cyan-glow'
                        : 'border-slate-700/80 bg-slate-900/70 text-slate-200 hover:border-cyan-400/60'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        tier.tier === 'Club'
                          ? 'bg-yellow-400'
                          : tier.tier === 'Lower'
                            ? 'bg-cyan-400'
                            : 'bg-sky-400'
                      }`}
                    />
                    <span className="font-semibold">{tier.label}</span>
                    <span className="font-display font-bold text-yellow-400">
                      from {formatInr(tier.startingPrice)}
                    </span>
                    <span className="text-[10px] text-slate-400">({tier.availableCount})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onQuickJumpSection('113')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                Section 113 · Kestrel Stand
              </button>
              <button
                type="button"
                onClick={() => onQuickJumpSection('110')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50"
              >
                110 · Kestrel Corner
              </button>
              {totalHeldSeats > 0 && (
                <button
                  type="button"
                  onClick={onOpenDrawer}
                  className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-yellow-300 gold-glow"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Your seats ({totalHeldSeats}) · {formatCountdown(remainingSeconds)}
                </button>
              )}
            </div>
          </div>
        )}

        {/* MODE 2: SECTION 3D SEAT GRID */}
        {mode === 'section' && activeSection && (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBackToBowl}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/60"
              >
                <ChevronLeft className="h-4 w-4 text-cyan-400" />
                Full Bowl
              </button>
              <div>
                <p className="font-display text-sm font-bold text-white">
                  Section {activeSection.sectionCode} · {activeSection.stand}
                </p>
                <p className="text-[11px] text-slate-400">
                  {activeSection.tier} Tier · Click any glowing cyan seat to fly into 360° eye-level POV
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs">
                <Filter className="h-3.5 w-3.5 text-cyan-400" />
                <label className="text-slate-400">Max INR</label>
                <input
                  type="number"
                  min={30}
                  max={300}
                  step={10}
                  value={filters.maxPrice}
                  onChange={(e) => onChangeFilters({ ...filters, maxPrice: e.target.value })}
                  placeholder="Any"
                  className="w-16 rounded bg-slate-950 px-2 py-0.5 text-xs text-white outline-none ring-1 ring-slate-700 focus:ring-cyan-400"
                />
                <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
                  <input
                    type="checkbox"
                    checked={filters.aisleOnly}
                    onChange={(e) => onChangeFilters({ ...filters, aisleOnly: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  Aisle
                </label>
              </div>

              {activeSection.sectionCode === '113' && (
                <button
                  type="button"
                  onClick={onQuickShowcaseSeat}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Eye className="h-3.5 w-3.5" />
                  113 ROW H · SEAT 15 POV
                </button>
              )}

              <button
                type="button"
                onClick={onOpenDrawer}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:border-cyan-400"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-yellow-400" />
                Your seats ({totalHeldSeats})
              </button>
            </div>
          </div>
        )}

        {/* MODE 3: 360-DEGREE EYE-LEVEL SEAT POV */}
        {mode === 'pov' && activePov && (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBackToSection}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400/60"
              >
                <ChevronLeft className="h-4 w-4 text-cyan-400" />
                Section {activePov.sectionCode}
              </button>

              <div className="border-l border-slate-700 pl-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold tracking-wide text-white sm:text-base">
                    {activePov.sectionCode} ROW {activePov.row} · SEAT {activePov.seatNumber}
                  </span>
                  <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                    Sightline {activePov.sightlineScore}/100
                  </span>
                  <span className="font-display text-sm font-bold text-yellow-400">
                    {formatInr(activePov.price)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  360° Eye-Level POV · Drag screen to look around · Elevation {activePov.rowElevationMeters}m
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {totalHeldSeats > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
                  <Clock className="h-3.5 w-3.5" />
                  Hold {formatCountdown(remainingSeconds)}
                </div>
              )}

              <button
                type="button"
                onClick={onOpenDrawer}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:border-cyan-400/60"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-cyan-400" />
                Your seats ({totalHeldSeats})
              </button>

              {activePov.status === 'available' && !selectedSeatIds.includes(activePov.seatId) && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onHoldActiveSeat}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/60 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isBusy ? 'Locking...' : 'Hold Seat (10m)'}
                </button>
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={onBuyNow}
                className="inline-flex items-center justify-center rounded-xl bg-yellow-400 px-5 py-2 font-display text-xs font-extrabold tracking-wider text-slate-950 uppercase transition hover:bg-yellow-300 disabled:opacity-50 gold-glow"
              >
                {isBusy ? 'Processing...' : 'BUY NOW'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
