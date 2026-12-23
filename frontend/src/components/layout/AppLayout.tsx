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

  // The ledger's filter bar is sticky, which `overflow-x: hidden` would break.
  const isLedger = isTradesDestination(currentDestination);

  return (
    <div className="app-ground flex min-h-dvh flex-col bg-canvas text-ink-2 fit:h-dvh">
      <Header
        ref={headerRef}
        activeDestination={currentDestination}
        onNavigate={handleNavigate}
      />

      <main
        className={`mx-auto w-full min-w-0 max-w-[90rem] flex-1 px-3 pb-24 pt-2 sm:px-4 md:px-6 md:pb-6 fit:min-h-0 fit:overflow-y-auto fit:pb-5 fit:pt-2 ${
          isLedger ? 'overflow-x-clip' : 'overflow-x-hidden'
        }`}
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
