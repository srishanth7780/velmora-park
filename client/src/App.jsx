import React, { useCallback, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { HoldProvider } from './context/HoldContext.jsx';
import { TopBar } from './components/layout/TopBar.jsx';
import { ProtectedRoute } from './components/layout/ProtectedRoute.jsx';
import { SeatDrawer } from './components/tickets/SeatDrawer.jsx';
import { ToastBanner } from './components/common/Toast.jsx';
import { StadiumExplorerPage } from './pages/StadiumExplorerPage.jsx';
import { CheckoutTicketsPage } from './pages/CheckoutTicketsPage.jsx';
import { AdminConsolePage } from './pages/AdminConsolePage.jsx';
import { AuthSecurityPage } from './pages/AuthSecurityPage.jsx';

function VelmoraShell() {
  const [activeEvent, setActiveEvent] = useState(null);
  const [toast, setToast] = useState(null);
  const [inventoryVersion, setInventoryVersion] = useState(0);

  const notify = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 4200 ? null : prev));
    }, 4500);
  }, []);

  const bumpInventory = useCallback(() => {
    setInventoryVersion((v) => v + 1);
  }, []);

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100">
      <TopBar activeEvent={activeEvent} />
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      <SeatDrawer onSeatsReleased={bumpInventory} onNotify={notify} />

      <main>
        <Routes>
          <Route
            path="/"
            element={
              <StadiumExplorerPage
                activeEvent={activeEvent}
                onEventLoaded={setActiveEvent}
                onNotify={notify}
                refreshToken={inventoryVersion}
              />
            }
          />
          <Route
            path="/tickets"
            element={
              <ProtectedRoute>
                <CheckoutTicketsPage
                  onNotify={notify}
                  onInventoryChanged={bumpInventory}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute roles={['admin', 'venue_manager', 'gate_staff']}>
                <AdminConsolePage
                  activeEvent={activeEvent}
                  onNotify={notify}
                  onInventoryChanged={bumpInventory}
                />
              </ProtectedRoute>
            }
          />
          <Route path="/auth" element={<AuthSecurityPage onNotify={notify} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HoldProvider>
        <VelmoraShell />
      </HoldProvider>
    </AuthProvider>
  );
}
