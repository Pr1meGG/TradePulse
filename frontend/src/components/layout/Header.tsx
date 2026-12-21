import React from 'react';
import { Menu, Plus, PlusCircle, Wallet } from 'lucide-react';
import { AccountSelector } from '../account/AccountSelector';
import { Button } from '../ui/Button';
import { useAccountStore } from '../../stores/useAccountStore';

interface HeaderProps {
  title: string;
  subtitle?: string;
  onOpenMobileMenu: () => void;
  onQuickImportClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  onOpenMobileMenu,
  onQuickImportClick,
}) => {
  const { setCreateAccountModalOpen, setAddTradeModalOpen, setCapitalEventsModalOpen } =
    useAccountStore();

  return (
    <header className="h-14 bg-[#0A0E17]/90 backdrop-blur-md border-b border-[#1E2638] px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0">
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 lg:hidden"
          aria-label="Open sidebar menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-sm font-semibold text-slate-100 tracking-tight">{title}</h1>
          {subtitle && <p className="text-[11px] text-slate-400 hidden sm:block">{subtitle}</p>}
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <AccountSelector />

        {/* Quick Add Trade Action */}
        <Button
          variant="primary"
          size="sm"
          onClick={() => setAddTradeModalOpen(true)}
          leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
          className="font-semibold shadow-sm"
        >
          Add Trade
        </Button>

        {/* Capital Movement Action */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setCapitalEventsModalOpen(true)}
          leftIcon={<Wallet className="w-3.5 h-3.5 text-indigo-400" />}
          className="hidden sm:inline-flex text-[11px]"
        >
          Capital
        </Button>

        {onQuickImportClick && (
          <Button
            variant="outline"
            size="sm"
            onClick={onQuickImportClick}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            className="hidden md:inline-flex text-[11px]"
          >
            Import
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCreateAccountModalOpen(true)}
          className="hidden lg:inline-flex text-[11px] text-slate-400"
        >
          New Book
        </Button>
      </div>
    </header>
  );
};
