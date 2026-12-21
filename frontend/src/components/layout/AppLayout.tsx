import React, { useEffect, useRef } from 'react';
import { Header } from './Header';
import {
  isTradesDestination,
  type NavDestination,
  type NavNavigateOptions,
} from './navigation';
import { CreateAccountModal } from '../account/CreateAccountModal';
import { AddTradeModal } from '../journal/AddTradeModal';
import { ToastContainer } from '../ui/ToastContainer';

export interface AppLayoutProps {
  activeDestination?: NavDestination;
  activeTab?: NavDestination;
  onSelectTab?: (destination: NavDestination, options?: NavNavigateOptions) => void;
  activeView?: NavDestination;
  onNavigate?: (destination: NavDestination, options?: NavNavigateOptions) => void;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  activeDestination,
  activeTab,
  onSelectTab,
  activeView,
  onNavigate,
  children,
}) => {
  const headerRef = useRef<HTMLElement>(null);
  const currentDestination: NavDestination =
    activeDestination || activeTab || activeView || 'dashboard';

  const handleNavigate = (destination: NavDestination, options?: NavNavigateOptions) => {
    onSelectTab?.(destination, options);
    onNavigate?.(destination, options);
  };

  // Keep CSS variable synced to live header height across scroll, resize, and breakpoint changes
  useEffect(() => {
    const headerEl = headerRef.current;
    if (!headerEl) return;

    const updateHeaderHeight = () => {
      const measured = headerEl.getBoundingClientRect().height || headerEl.offsetHeight;
      if (measured > 0) {
        document.documentElement.style.setProperty('--app-header-height', `${measured}px`);
      }
    };

    updateHeaderHeight();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateHeaderHeight);
      observer.observe(headerEl);
    }

    window.addEventListener('resize', updateHeaderHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeaderHeight);
    };
  }, []);

  const isLedger = isTradesDestination(currentDestination);
  const isDashboard = currentDestination === 'dashboard';

  return (
    <div className="flex min-h-screen flex-col bg-[#080B11] text-slate-200">
      <Header
        ref={headerRef}
        activeDestination={currentDestination}
        onNavigate={handleNavigate}
      />

      <main
        className={`w-full min-w-0 flex-1 ${
          isLedger ? 'overflow-x-clip' : 'overflow-x-hidden'
        } ${isDashboard ? 'p-3 sm:p-4 lg:px-6' : 'p-4 lg:p-6'}`}
      >
        {children}
      </main>

      {/* Global Modals & Toast notifications */}
      <AddTradeModal />
      <CreateAccountModal />
      <ToastContainer />
    </div>
  );
};
