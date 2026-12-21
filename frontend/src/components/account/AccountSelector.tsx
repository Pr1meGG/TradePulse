import React, { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { accountsApi } from '../../api/accountsApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { ChevronDown, Plus, Check, Wallet } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export const AccountSelector: React.FC = () => {
  const { selectedAccountId, setSelectedAccountId, setCreateAccountModalOpen } = useAccountStore();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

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

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) || accounts[0];

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        disabled={isLoading}
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-[#0F1420] border border-[#1E2638] hover:border-[#2A364F] transition text-left focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label="Select trading account book"
      >
        <div className="p-1.5 rounded bg-blue-500/10 text-blue-400">
          <Wallet className="w-4 h-4" />
        </div>
        <div className="min-w-0 pr-1">
          <div className="text-xs font-semibold text-slate-100 truncate max-w-[140px] sm:max-w-[180px]">
            {selectedAccount ? selectedAccount.name : 'Select Account'}
          </div>
          <div className="text-[10px] text-slate-400 truncate">
            {selectedAccount?.broker || selectedAccount?.currency || 'No account'}
            {selectedAccount?.initial_balance !== null && selectedAccount?.initial_balance !== undefined
              ? ` • ${formatCurrency(selectedAccount.initial_balance, selectedAccount.currency)}`
              : ''}
          </div>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-auto shrink-0" />
      </button>

      {isOpen && (
        <div
          className="absolute left-0 mt-1.5 w-64 rounded-xl border border-[#1E2638] bg-[#0F1420] p-1.5 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-100"
          role="listbox"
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
                    <div className="font-medium text-slate-200 truncate">{acc.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {acc.currency} • {acc.broker || 'Manual Book'}
                      {acc.initial_balance !== null && (
                        <span> • Init: {formatCurrency(acc.initial_balance, acc.currency)}</span>
                      )}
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
