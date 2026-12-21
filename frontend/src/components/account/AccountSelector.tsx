import React, { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { accountsApi } from '../../api/accountsApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { ChevronDown, Plus, Check, Wallet } from 'lucide-react';

interface AccountSelectorProps {
  compact?: boolean;
}

export const AccountSelector: React.FC<AccountSelectorProps> = ({ compact = false }) => {
  const { selectedAccountId, setSelectedAccountId, setCreateAccountModalOpen } = useAccountStore();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ['accounts'],
    queryFn: () => accountsApi.getAccounts(true),
  });

  // Auto-select first active account if none selected
  useEffect(() => {
    if (accounts.length > 0 && !selectedAccountId) {
      const active = accounts.find((a) => a.is_active) || accounts[0];
      setSelectedAccountId(active.id);
    }
  }, [accounts, selectedAccountId, setSelectedAccountId]);

  // Click outside and Escape dismissal
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const matchingAccount = accounts.find((a) => a.id === selectedAccountId);
  const selectedAccount = compact ? matchingAccount : matchingAccount || accounts[0];
  const accountName = selectedAccount?.name ?? (compact && selectedAccountId ? 'Account unavailable' : 'Select Account');

  return (
    <div
      className={compact ? 'min-w-0 max-w-full flex-1 md:relative md:flex-none' : 'relative'}
      ref={dropdownRef}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        disabled={isLoading}
        className={`flex items-center rounded-lg bg-[#0F1420] border border-[#1E2638] hover:border-[#2A364F] transition text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
          compact
            ? 'h-8 w-full min-w-0 gap-1.5 px-2 py-0 md:h-9 md:w-auto md:max-w-[165px] lg:max-w-[205px] md:gap-2 md:px-2.5'
            : 'gap-2.5 px-3 py-1.5'
        }`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={compact && selectedAccount
          ? `Select trading account book. Current account: ${selectedAccount.name}`
          : 'Select trading account book'}
        title={compact ? selectedAccount?.name : undefined}
      >
        <div className={`shrink-0 rounded bg-blue-500/10 text-blue-400 ${compact ? 'p-1' : 'p-1.5'}`}>
          <Wallet className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 pr-0.5">
          <div className={`font-semibold text-slate-100 truncate ${compact ? 'text-[11px] leading-tight md:text-xs' : 'text-xs max-w-[140px] sm:max-w-[180px]'}`}>
            {accountName}
          </div>
          <div className={`text-[10px] text-slate-400 truncate ${compact ? 'hidden md:block leading-tight' : ''}`}>
            {selectedAccount ? selectedAccount.broker || 'Manual Book' : 'No account'}
          </div>
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 ml-auto shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          className={`absolute mt-1 rounded-xl border border-[#1E2638] bg-[#0F1420] p-1.5 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-100 ${
            compact
              ? 'left-2 right-2 top-full max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-var(--app-header-height,4.5rem)-1rem)] overflow-y-auto md:left-auto md:right-0 md:mt-1.5 md:w-64'
              : 'left-0 mt-1.5 w-64'
          }`}
          role="listbox"
          aria-label="Trading books"
        >
          <div className="px-2 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Trading Books
          </div>
          <div className="max-h-60 overflow-y-auto space-y-0.5">
            {accounts.map((acc) => {
              const isSelected = acc.id === selectedAccount?.id;
              return (
                <button
                  key={acc.id}
                  onClick={() => {
                    setSelectedAccountId(acc.id);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition ${
                    isSelected
                      ? 'bg-blue-600/15 text-blue-300 font-medium'
                      : 'text-slate-300 hover:bg-[#161D2E] hover:text-white'
                  }`}
                  role="option"
                  aria-selected={isSelected}
                >
                  <div className="min-w-0">
                    <div className={`font-medium text-slate-200 ${compact ? '[overflow-wrap:anywhere]' : 'truncate'}`}>{acc.name}</div>
                    <div className="text-[10px] text-slate-400">
                      INR (₹) • {acc.broker || 'Manual Book'}
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-blue-400 shrink-0" />}
                </button>
              );
            })}
            {accounts.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                No trading accounts found.
              </div>
            )}
          </div>

          <div className="pt-1.5 mt-1 border-t border-[#1E2638]">
            <button
              onClick={() => {
                setIsOpen(false);
                setCreateAccountModalOpen(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-blue-400 hover:bg-blue-500/10 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Book</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
