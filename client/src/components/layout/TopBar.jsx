import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Shield, Ticket, User, Compass, Clock, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useHolds, formatCountdown } from '../../context/HoldContext.jsx';

export function TopBar({ activeEvent }) {
  const location = useLocation();
  const { user, isAuthenticated, logout } = useAuth();
  const { totalHeldSeats, remainingSeconds, setDrawerOpen } = useHolds();

  const kickoffDisplay = activeEvent?.kickoffAt
    ? new Date(activeEvent.kickoffAt).toLocaleString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
      }) + ' UTC'
    : '13 Mar 2027 · 15:00';

  const navItems = [
    { to: '/', label: '3D Stadium', icon: Compass },
    { to: '/tickets', label: 'My Tickets', icon: Ticket },
    ...(user && ['admin', 'venue_manager', 'gate_staff'].includes(user.role)
      ? [{ to: '/admin', label: 'Venue Ops', icon: Shield }]
      : []),
    { to: '/auth', label: isAuthenticated ? user.name.split(' ')[0] : 'Sign In', icon: User },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#050914]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: VELMORA PARK | Tickets */}
        <div className="flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/50 bg-cyan-500/15 font-display text-sm font-bold text-cyan-300 cyan-glow">
              VP
            </div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold tracking-[0.16em] text-white sm:text-base">
                VELMORA PARK
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-xs font-semibold tracking-wider text-cyan-400 uppercase sm:text-sm">
                Tickets
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/40'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Match Title & Kickoff Date/Time + Live Hold Pill */}
        <div className="flex items-center gap-3">
          {totalHeldSeats > 0 && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="hidden items-center gap-1.5 rounded-lg border border-yellow-400/50 bg-yellow-400/15 px-2.5 py-1 text-xs font-bold text-yellow-300 sm:inline-flex"
            >
              <Clock className="h-3.5 w-3.5" />
              {totalHeldSeats} Held · {formatCountdown(remainingSeconds)}
            </button>
          )}

          <div className="text-right">
            <p className="font-display text-xs font-bold text-white sm:text-sm">
              {activeEvent?.title || 'Velmora City v Greenhaven'}
            </p>
            <p className="text-[11px] font-medium text-cyan-300/90">{kickoffDisplay}</p>
          </div>

          {isAuthenticated && (
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="hidden rounded-lg border border-slate-800 p-2 text-slate-400 hover:border-slate-700 hover:text-white sm:inline-flex"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <div className="flex items-center justify-around border-t border-slate-800/70 px-2 py-1.5 md:hidden">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                active ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-400'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}
