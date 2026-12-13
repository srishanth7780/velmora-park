import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/endpoints.js';
import { useAuth } from './AuthContext.jsx';

const HoldContext = createContext(null);

export function HoldProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [holds, setHolds] = useState([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [drawerOpen, setDrawerOpen] = useState(false);

  const syncHolds = useCallback(async () => {
    if (!isAuthenticated) {
      setHolds([]);
      return;
    }
    try {
      const res = await api.getActiveHolds();
      const serverNowMs = res.data?.serverNow ? new Date(res.data.serverNow).getTime() : Date.now();
      setServerOffsetMs(serverNowMs - Date.now());
      setHolds(res.data?.holds || []);
    } catch {
      // Silent retry next action
    }
  }, [isAuthenticated]);

  useEffect(() => {
    syncHolds();
  }, [syncHolds]);

  // 1-second countdown ticker synced to server clock offset
  useEffect(() => {
    if (holds.length === 0) return undefined;
    const id = setInterval(() => {
      const syncedNow = Date.now() + serverOffsetMs;
      setNowTick(syncedNow);
      setHolds((prev) => prev.filter((h) => new Date(h.expiresAt).getTime() > syncedNow));
    }, 1000);
    return () => clearInterval(id);
  }, [holds.length, serverOffsetMs]);

  const primaryHold = holds[0] || null;

  const remainingSeconds = useMemo(() => {
    if (!primaryHold) return 0;
    const syncedNow = nowTick || Date.now() + serverOffsetMs;
    return Math.max(0, Math.floor((new Date(primaryHold.expiresAt).getTime() - syncedNow) / 1000));
  }, [primaryHold, nowTick, serverOffsetMs]);

  const holdSeats = useCallback(
    async (eventId, seatIds) => {
      const res = await api.createHold({ eventId, seatIds });
      await syncHolds();
      return res.data;
    },
    [syncHolds]
  );

  const extendHold = useCallback(
    async (holdId, extraMinutes = 3) => {
      const res = await api.extendHold(holdId, extraMinutes);
      await syncHolds();
      return res.data;
    },
    [syncHolds]
  );

  const releaseHold = useCallback(
    async (holdId) => {
      const res = await api.releaseHold(holdId);
      await syncHolds();
      return res.data;
    },
    [syncHolds]
  );

  const totalHeldSeats = useMemo(
    () => holds.reduce((sum, h) => sum + (h.seatIds?.length || 0), 0),
    [holds]
  );

  return (
    <HoldContext.Provider
      value={{
        holds,
        primaryHold,
        totalHeldSeats,
        remainingSeconds,
        drawerOpen,
        setDrawerOpen,
        syncHolds,
        holdSeats,
        extendHold,
        releaseHold,
      }}
    >
      {children}
    </HoldContext.Provider>
  );
}

export function useHolds() {
  const ctx = useContext(HoldContext);
  if (!ctx) throw new Error('useHolds must be used inside HoldProvider');
  return ctx;
}

export function formatCountdown(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
