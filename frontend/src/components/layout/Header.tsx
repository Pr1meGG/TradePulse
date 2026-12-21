import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  History,
  LayoutDashboard,
  MoreVertical,
  PieChart,
  Plus,
  Settings,
  Tags,
  TrendingUp,
} from 'lucide-react';
import { analyticsApi } from '../../api/analyticsApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { AccountSelector } from '../account/AccountSelector';
import { Button } from '../ui/Button';
import {
  isAnalyticsDestination,
  isTradesDestination,
  type NavDestination,
  type NavNavigateOptions,
} from './navigation';

interface HeaderProps {
  activeDestination: NavDestination;
  onNavigate: (destination: NavDestination, options?: NavNavigateOptions) => void;
}

interface PrimaryNavItem {
  id: 'dashboard' | 'trades' | 'analytics' | 'imports';
  label: string;
  isActive: (destination: NavDestination) => boolean;
}

interface OverflowMenuItem {
  id: NavDestination;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  resetOverview?: boolean;
  separatorBefore?: boolean;
}

const PRIMARY_NAV_ITEMS: PrimaryNavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    isActive: (dest) => dest === 'dashboard',
  },
  {
    id: 'trades',
    label: 'Trades',
    isActive: isTradesDestination,
  },
  {
    id: 'analytics',
    label: 'Analytics',
    isActive: isAnalyticsDestination,
  },
  {
    id: 'imports',
    label: 'Import',
    isActive: (dest) => dest === 'imports',
  },
];

const OVERFLOW_MENU_ITEMS: OverflowMenuItem[] = [
  {
    id: 'dashboard',
    label: 'Overview',
    description: 'Reset dashboard view',
    icon: LayoutDashboard,
    resetOverview: true,
  },
  {
    id: 'performance',
    label: 'Performance',
    description: 'Calendar & breakdowns',
    icon: TrendingUp,
  },
  {
    id: 'distribution',
    label: 'P&L Distribution',
    description: 'P&L histogram',
    icon: PieChart,
  },
  {
    id: 'recent-trades',
    label: 'Recent Trades',
    description: 'Latest executions',
    icon: History,
  },
  {
    id: 'strategies',
    label: 'Strategies',
    description: 'Strategy analytics',
    icon: Tags,
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Account, tags & guide',
    icon: Settings,
    separatorBefore: true,
  },
];

export const Header = forwardRef<HTMLElement, HeaderProps>(function Header(
  { activeDestination, onNavigate },
  ref
) {
  const { selectedAccountId, setAddTradeModalOpen } = useAccountStore();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuId = useId();
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuItemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Shares the DashboardView query key so counts stay live after any trade mutation/import/account switch
  const { data: summary } = useQuery({
    queryKey: ['analytics', 'summary', selectedAccountId],
    queryFn: () => (selectedAccountId ? analyticsApi.getSummary(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  const liveTradeCount =
    selectedAccountId && typeof summary?.total_trades === 'number'
      ? summary.total_trades
      : null;

  const formattedCount =
    liveTradeCount !== null
      ? liveTradeCount > 9999
        ? '9999+'
        : liveTradeCount.toLocaleString()
      : null;

  // Close overflow menu on outside pointer click or Escape
  useEffect(() => {
    if (!isMenuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  // Focus active or first menuitem when menu opens
  useEffect(() => {
    if (!isMenuOpen) return;
    const activeIndex = OVERFLOW_MENU_ITEMS.findIndex((item) => item.id === activeDestination);
    const targetIndex = activeIndex >= 0 ? activeIndex : 0;
    const target = menuItemRefs.current[targetIndex];
    if (target) {
      target.focus();
    }
  }, [isMenuOpen, activeDestination]);

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = menuItemRefs.current.filter(Boolean) as HTMLButtonElement[];
    if (items.length === 0) return;

    const currentIndex = items.findIndex((el) => el === document.activeElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const handlePrimaryClick = (item: PrimaryNavItem) => {
    setIsMenuOpen(false);
    if (item.id === 'dashboard') {
      onNavigate('dashboard', { resetOverview: true });
    } else {
      onNavigate(item.id);
    }
  };

  const handleOverflowSelect = (item: OverflowMenuItem) => {
    setIsMenuOpen(false);
    menuButtonRef.current?.focus({ preventScroll: true });
    onNavigate(item.id, item.resetOverview ? { resetOverview: true } : undefined);
  };

  const renderCountBadge = (active: boolean) => {
    if (formattedCount === null) return null;
    return (
      <span
        data-testid="nav-trades-count"
        className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-mono font-semibold leading-none tabular-nums ${
          active
            ? 'bg-blue-500/25 text-blue-200 border border-blue-400/30'
            : 'bg-[#161D2E] text-slate-300 border border-[#243047]'
        }`}
      >
        {formattedCount}
      </span>
    );
  };

  return (
    <header
      ref={ref}
      className="sticky top-0 z-30 w-full shrink-0 border-b border-[#1E2638] bg-[#0A0E17]/95 backdrop-blur-md"
    >
      <div className="w-full md:flex md:h-14 md:items-center md:justify-between md:gap-2 md:px-4 lg:gap-4 lg:px-6">
        {/* Row 1 on mobile (logo, account picker, + Trade, overflow menu); left/right groups on md+ */}
        <div className="relative z-40 flex h-10 items-center justify-between gap-1 px-2 min-[390px]:gap-1.5 min-[390px]:px-2.5 md:static md:z-auto md:flex-1 md:min-w-0 md:h-auto md:px-0 md:gap-3 lg:gap-5">
          {/* Left: Logo + Desktop primary navigation */}
          <div className="flex shrink-0 items-center md:gap-3 lg:gap-5">
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                onNavigate('dashboard', { resetOverview: true });
              }}
              aria-label="TradePulse — reset to Dashboard overview"
              className="flex items-center gap-1.5 rounded-lg p-0.5 text-left transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white shadow-sm shadow-blue-500/30">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="hidden min-[380px]:inline text-[11px] font-bold uppercase tracking-tight text-slate-100 md:text-sm md:tracking-wider">
                TradePulse
              </span>
              <span className="hidden xl:inline-flex items-center rounded border border-emerald-500/20 bg-emerald-500/10 px-1 py-0.5 text-[10px] font-mono text-emerald-400 leading-none">
                PRO
              </span>
            </button>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex md:items-center md:gap-0.5 lg:gap-1"
            >
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active = item.isActive(activeDestination);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handlePrimaryClick(item)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 lg:px-3 ${
                      active
                        ? 'border-blue-500/35 bg-blue-600/15 text-blue-300 shadow-sm'
                        : 'border-transparent text-slate-300 hover:bg-[#131B2C] hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.id === 'trades' && renderCountBadge(active)}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right action group: Account picker, blue + Trade, ⋮ menu */}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-1 min-[390px]:gap-1.5 md:flex-none md:gap-2 lg:gap-2.5">
            <AccountSelector compact />

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setIsMenuOpen(false);
                setAddTradeModalOpen(true);
              }}
              leftIcon={<Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              aria-label="Add Trade"
              className="h-8 shrink-0 gap-1 whitespace-nowrap px-2 text-[11px] font-semibold shadow-sm md:h-9 md:gap-1.5 md:px-3 md:text-xs"
            >
              Trade
            </Button>

            {/* Overflow accessible menu */}
            <div className="shrink-0 md:relative" ref={menuContainerRef}>
              <button
                ref={menuButtonRef}
                type="button"
                aria-label="More navigation menu"
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                aria-controls={menuId}
                onClick={() => setIsMenuOpen((prev) => !prev)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 md:h-9 md:w-9 ${
                  isMenuOpen
                    ? 'border-blue-500/40 bg-[#161D2E] text-white'
                    : 'border-[#1E2638] bg-[#0F1420] text-slate-300 hover:border-[#2A364F] hover:text-white'
                }`}
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>

              {isMenuOpen && (
                <div
                  id={menuId}
                  role="menu"
                  aria-label="More views and settings"
                  onKeyDown={handleMenuKeyDown}
                  className="absolute right-2 top-full z-50 mt-1 w-60 max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-var(--app-header-height,4.5rem)-1rem)] overflow-y-auto rounded-xl border border-[#1E2638] bg-[#0F1420] p-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-100 md:right-0 md:mt-1.5 md:w-64"
                >
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Views &amp; Tools
                  </div>
                  {OVERFLOW_MENU_ITEMS.map((item, idx) => {
                    const Icon = item.icon;
                    const active = activeDestination === item.id;
                    return (
                      <React.Fragment key={item.id}>
                        {item.separatorBefore && (
                          <div
                            role="separator"
                            className="my-1 border-t border-[#1E2638]"
                          />
                        )}
                        <button
                          ref={(el) => {
                            menuItemRefs.current[idx] = el;
                          }}
                          type="button"
                          role="menuitem"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => handleOverflowSelect(item)}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                            active
                              ? 'bg-blue-600/15 text-blue-300'
                              : 'text-slate-200 hover:bg-[#161D2E] hover:text-white'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-blue-400' : 'text-slate-400'
                            }`}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium leading-tight">
                              {item.label}
                            </span>
                            <span className="block text-[10px] text-slate-400 leading-tight mt-0.5">
                              {item.description}
                            </span>
                          </span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2 on mobile (< md): compact primary destination strip fitting 320px and 390px without overflow */}
        <nav
          aria-label="Mobile primary navigation"
          className="relative z-10 grid grid-cols-[1.15fr_1.2fr_1fr_0.8fr] gap-0.5 border-t border-[#1E2638]/80 px-1.5 py-1 md:hidden"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const active = item.isActive(activeDestination);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePrimaryClick(item)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex h-8 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-1 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  active
                    ? 'border-blue-500/35 bg-blue-600/15 text-blue-300'
                    : 'border-transparent text-slate-300 hover:bg-[#131B2C] hover:text-white'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {item.id === 'trades' && renderCountBadge(active)}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
});
