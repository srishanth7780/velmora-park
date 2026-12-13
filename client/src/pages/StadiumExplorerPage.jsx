import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, Users, Radio } from 'lucide-react';
import { api } from '../api/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useHolds } from '../context/HoldContext.jsx';
import { StadiumCanvas } from '../components/stadium3d/StadiumCanvas.jsx';
import { BottomHud } from '../components/stadium3d/BottomHud.jsx';
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx';
import { formatInr } from '../utils/currency.js';

export function StadiumExplorerPage({ activeEvent, onEventLoaded, onNotify, refreshToken }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const {
    holds,
    totalHeldSeats,
    remainingSeconds,
    setDrawerOpen,
    holdSeats,
  } = useHolds();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('bowl'); // 'bowl' | 'section' | 'pov'
  const [highlightedTier, setHighlightedTier] = useState(null);
  const [hoveredSection, setHoveredSection] = useState(null);
  const [activeSection, setActiveSection] = useState(null);
  const [sectionSeats, setSectionSeats] = useState([]);
  const [activePov, setActivePov] = useState(null);
  const [filters, setFilters] = useState({ maxPrice: '', aisleOnly: false });
  const [isBusy, setIsBusy] = useState(false);

  const heldSeatIds = useMemo(
    () => holds.flatMap((h) => (h.seatIds || []).map((s) => (typeof s === 'string' ? s : s._id))),
    [holds]
  );

  const loadOverview = useCallback(async () => {
    try {
      let targetEventId = activeEvent?._id;
      if (!targetEventId) {
        const eventsRes = await api.listEvents({ limit: 10 });
        const flagship =
          eventsRes.data?.events?.find((e) => e.title?.includes('Greenhaven')) ||
          eventsRes.data?.events?.[0];
        if (!flagship) {
          setLoading(false);
          return;
        }
        targetEventId = flagship._id;
        onEventLoaded?.(flagship);
      }

      const ovRes = await api.getStadiumOverview(targetEventId);
      setOverview(ovRes.data);
      if (ovRes.data?.event) onEventLoaded?.(ovRes.data.event);
    } catch (err) {
      onNotify?.(
        err.response?.data?.message || 'Unable to load Velmora Park stadium overview. Is the backend running?',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [activeEvent?._id, onEventLoaded, onNotify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, refreshToken]);

  const loadSectionSeats = useCallback(
    async (sectionObj, filterState = filters) => {
      if (!overview?.event?._id || !sectionObj?.sectionCode) return;
      const params = { limit: 400 };
      if (filterState.maxPrice) params['price[lte]'] = Number(filterState.maxPrice);
      if (filterState.aisleOnly) params.aisle = 'true';

      try {
        const res = await api.getSectionSeats(overview.event._id, sectionObj.sectionCode, params);
        setSectionSeats(res.data?.seats || []);
        setActiveSection({
          ...sectionObj,
          geometry: res.data?.section?.geometry || sectionObj.geometry,
        });
      } catch (err) {
        onNotify?.(err.response?.data?.message || 'Failed to load section seats.', 'error');
      }
    },
    [overview?.event?._id, filters, onNotify]
  );

  useEffect(() => {
    if (mode === 'section' && activeSection) {
      loadSectionSeats(activeSection, filters);
    }
  }, [filters, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectSection = useCallback(
    async (sectionObj) => {
      setActivePov(null);
      setActiveSection(sectionObj);
      setMode('section');
      await loadSectionSeats(sectionObj, filters);
    },
    [loadSectionSeats, filters]
  );

  const handleQuickJumpSection = useCallback(
    async (code) => {
      const target = overview?.sections?.find((s) => s.sectionCode === code);
      if (target) {
        await handleSelectSection(target);
      }
    },
    [overview?.sections, handleSelectSection]
  );

  const handleSelectSeatForPov = useCallback(
    async (seat) => {
      if (!overview?.event?._id || !seat?._id) return;
      try {
        const res = await api.getSeatPov(overview.event._id, seat._id);
        setActivePov(res.data.pov);
        setMode('pov');
      } catch (err) {
        onNotify?.(err.response?.data?.message || 'Failed to load seat POV.', 'error');
      }
    },
    [overview?.event?._id, onNotify]
  );

  const handleQuickShowcaseSeat = useCallback(async () => {
    const target =
      sectionSeats.find((s) => s.sectionCode === '113' && s.row === 'H' && s.seatNumber === 15) ||
      sectionSeats.find((s) => s.status === 'available');
    if (target) {
      await handleSelectSeatForPov(target);
    }
  }, [sectionSeats, handleSelectSeatForPov]);

  const handleHoldActiveSeat = useCallback(async () => {
    if (!activePov?.seatId || !overview?.event?._id) return;
    if (!isAuthenticated) {
      onNotify?.('Sign in (or use 1-click Demo Fan login) to lock seats for 10 minutes.', 'info');
      navigate('/auth', { state: { from: '/' } });
      return;
    }

    setIsBusy(true);
    try {
      await holdSeats(overview.event._id, [activePov.seatId]);
      onNotify?.(`Locked ${activePov.seatKey} for 10 minutes!`, 'success');
      if (activeSection) await loadSectionSeats(activeSection, filters);
      await loadOverview();
      const povRes = await api.getSeatPov(overview.event._id, activePov.seatId);
      setActivePov(povRes.data.pov);
    } catch (err) {
      onNotify?.(err.response?.data?.message || 'Could not hold seat.', 'error');
    } finally {
      setIsBusy(false);
    }
  }, [
    activePov,
    overview?.event?._id,
    isAuthenticated,
    navigate,
    holdSeats,
    activeSection,
    loadSectionSeats,
    filters,
    loadOverview,
    onNotify,
  ]);

  const handleBuyNow = useCallback(async () => {
    if (!isAuthenticated) {
      onNotify?.('Sign in to complete your atomic seat reservation and checkout.', 'info');
      navigate('/auth', { state: { from: '/tickets' } });
      return;
    }

    // If the user is viewing an available seat that isn't held yet, atomically lock it first!
    if (
      activePov &&
      activePov.status === 'available' &&
      !heldSeatIds.includes(activePov.seatId)
    ) {
      setIsBusy(true);
      try {
        await holdSeats(overview.event._id, [activePov.seatId]);
        onNotify?.(`Reserved ${activePov.seatKey} — redirecting to atomic checkout.`, 'success');
        navigate('/tickets');
      } catch (err) {
        onNotify?.(err.response?.data?.message || 'Unable to reserve seat.', 'error');
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (totalHeldSeats > 0) {
      navigate('/tickets');
    } else {
      onNotify?.('Select an available seat to lock before checkout.', 'info');
    }
  }, [
    isAuthenticated,
    navigate,
    activePov,
    heldSeatIds,
    holdSeats,
    overview?.event?._id,
    totalHeldSeats,
    onNotify,
  ]);

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center bg-[#050914]">
        <LoadingSpinner label="Rendering Velmora Park 3D Bowl..." />
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20 text-center">
        <h2 className="font-display text-2xl font-bold text-white">No Seeded Event Found</h2>
        <p className="mt-2 text-sm text-slate-400">
          Run <code className="rounded bg-slate-800 px-2 py-0.5 text-cyan-300">npm run seed</code> inside the project root to populate Velmora Park and all 24 3D stadium sections.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] w-full overflow-hidden bg-[#050914]">
      {/* Top-Left Live Mode & Telemetry Overlay */}
      <div className="pointer-events-none fixed left-4 top-20 z-20 flex flex-col gap-2 sm:left-6">
        <div className="pointer-events-auto inline-flex items-center gap-3 rounded-xl border border-slate-800/80 bg-[#070d1d]/85 px-3.5 py-2 text-xs backdrop-blur-md">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            LIVE INVENTORY
          </span>
          <span className="text-slate-600">|</span>
          <span className="inline-flex items-center gap-1 text-slate-200">
            <Users className="h-3.5 w-3.5 text-cyan-400" />
            <strong>{overview.overall.availableSeats.toLocaleString()}</strong> /{' '}
            {overview.overall.totalCapacity.toLocaleString()} open
          </span>
          <span className="hidden text-slate-600 sm:inline">|</span>
          <span className="hidden items-center gap-1 text-slate-300 sm:inline-flex">
            <Layers className="h-3.5 w-3.5 text-yellow-400" />
            {mode === 'bowl'
              ? 'Mode 1 · 3D Bowl Overview'
              : mode === 'section'
                ? `Mode 2 · Section ${activeSection?.sectionCode} Grid`
                : `Mode 3 · 360° Eye-Level POV`}
          </span>
        </div>

        {/* Live Seat Legend when in Section Grid Mode */}
        {mode === 'section' && (
          <div className="pointer-events-auto inline-flex flex-wrap items-center gap-3 rounded-xl border border-slate-800/80 bg-[#070d1d]/85 px-3.5 py-1.5 text-[11px] text-slate-300 backdrop-blur-md">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#00d4ff]" /> Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#34d399]" /> Your Hold
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" /> Held
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#334155]" /> Sold
            </span>
          </div>
        )}

        {mode === 'bowl' && hoveredSection && (
          <div className="hidden rounded-xl border border-cyan-500/40 bg-[#070d1d]/90 px-3.5 py-2 text-xs backdrop-blur-md sm:block">
            <span className="font-display font-bold text-cyan-300">
              {hoveredSection.sectionCode} · {hoveredSection.name}
            </span>{' '}
            <span className="text-slate-300">
              — {hoveredSection.availableCount} seats from{' '}
              <strong className="text-yellow-400">{formatInr(hoveredSection.minPrice)}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Main 3D Three.js + React Three Fiber Canvas */}
      <StadiumCanvas
        mode={mode}
        sections={overview.sections}
        activeSection={activeSection}
        sectionSeats={sectionSeats}
        selectedSeatIds={heldSeatIds}
        activePov={activePov}
        highlightedTier={highlightedTier}
        onSelectSection={handleSelectSection}
        onHoverSection={setHoveredSection}
        onSelectSeatForPov={handleSelectSeatForPov}
      />

      {/* Bottom Interactive HUD Bar */}
      <BottomHud
        mode={mode}
        tiers={overview.tiers}
        highlightedTier={highlightedTier}
        onToggleTier={setHighlightedTier}
        activeSection={activeSection}
        activePov={activePov}
        filters={filters}
        onChangeFilters={setFilters}
        selectedSeatIds={heldSeatIds}
        onBackToBowl={() => {
          setMode('bowl');
          setActiveSection(null);
          setActivePov(null);
          setSectionSeats([]);
        }}
        onBackToSection={() => {
          setMode('section');
          setActivePov(null);
        }}
        onQuickJumpSection={handleQuickJumpSection}
        onQuickShowcaseSeat={handleQuickShowcaseSeat}
        onHoldActiveSeat={handleHoldActiveSeat}
        onOpenDrawer={() => setDrawerOpen(true)}
        onBuyNow={handleBuyNow}
        totalHeldSeats={totalHeldSeats}
        remainingSeconds={remainingSeconds}
        isBusy={isBusy}
      />
    </div>
  );
}
