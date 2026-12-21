import React, { useState } from 'react';
import { Sidebar, type NavTab } from './Sidebar';
import { Header } from './Header';
import { CreateAccountModal } from '../account/CreateAccountModal';
import { CapitalEventsModal } from '../account/CapitalEventsModal';
import { AddTradeModal } from '../journal/AddTradeModal';
import { ToastContainer } from '../ui/ToastContainer';

export interface AppLayoutProps {
  activeTab?: NavTab;
  onSelectTab?: (tab: NavTab) => void;
  activeView?: NavTab;
  onNavigate?: (tab: NavTab) => void;
  children: React.ReactNode;
  headerTitle?: string;
  headerSubtitle?: string;
  onQuickImportClick?: () => void;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  activeTab,
  onSelectTab,
  activeView,
  onNavigate,
  children,
  headerTitle,
  headerSubtitle,
  onQuickImportClick,
}) => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const currentTab: NavTab = activeTab || activeView || 'dashboard';

  const handleSelect = (tab: NavTab) => {
    onSelectTab?.(tab);
    onNavigate?.(tab);
  };

  const getTitle = () => {
    if (headerTitle) return headerTitle;
    switch (currentTab) {
      case 'dashboard':
        return 'Performance Dashboard';
      case 'trades':
        return 'Trade Journal Ledger';
      case 'analytics':
        return 'Performance Analytics';
      case 'imports':
        return 'Trade Ingestion Pipeline';
      case 'tags':
        return 'Strategy Tags';
      case 'settings':
        return 'Account Settings';
      default:
        return 'TradePulse';
    }
  };

  return (
    <div className="min-h-screen bg-[#080B11] text-slate-200 flex">
      {/* Sidebar */}
      <Sidebar
        activeTab={currentTab}
        onSelectTab={handleSelect}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        <Header
          title={getTitle()}
          subtitle={headerSubtitle}
          onOpenMobileMenu={() => setIsMobileOpen(true)}
          onQuickImportClick={onQuickImportClick || (() => handleSelect('imports'))}
        />
        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">{children}</main>
      </div>

      {/* Global Modals & Toast notifications */}
      <AddTradeModal />
      <CapitalEventsModal />
      <CreateAccountModal />
      <ToastContainer />
    </div>
  );
};
