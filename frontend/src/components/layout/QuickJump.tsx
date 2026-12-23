import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Command } from 'cmdk';
import {
  BookOpen,
  ChartColumn,
  Eye,
  EyeOff,
  LayoutDashboard,
  List,
  Plus,
  Search,
  Settings,
  Tags,
  Upload,
} from 'lucide-react';
import { accountsApi } from '../../api/accountsApi';
import { tradesApi } from '../../api/tradesApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { usePreferencesStore } from '../../stores/usePreferencesStore';
import { formatDay } from '../../utils/formatters';
import { Pnl } from '../ui/Pnl';
import { useDialog } from '../ui/useDialog';
import type { NavDestination } from './navigation';

interface QuickJumpProps {
  onClose: () => void;
  onNavigate: (destination: NavDestination) => void;
  onSelectTrade: (tradeId: string) => void;
}

const PAGES = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'trades', label: 'Trades', icon: List },
  { id: 'analytics', label: 'Analytics', icon: ChartColumn },
  { id: 'imports', label: 'Import', icon: Upload },
  { id: 'tags', label: 'Tags', icon: Tags },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

const ITEM =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink-2 data-[selected=true]:bg-accent-soft data-[selected=true]:text-ink [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted';
const GROUP =
  '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted';

/** Cmd or Ctrl K: go to a page, find a trade, switch book or run an action. */
export default function QuickJump({ onClose, onNavigate, onSelectTrade }: QuickJumpProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState('');
  const { selectedAccountId, setSelectedAccountId, setAddTradeModalOpen } = useAccountStore();
  const { hideAmounts, setHideAmounts } = usePreferencesStore();
  const accounts = useQueryClient().getQueryData<Awaited<ReturnType<typeof accountsApi.getAccounts>>>(['accounts']);

  useDialog(panelRef, { isOpen: true, onClose });

  // Ask the server once typing pauses.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(text.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [text]);

  const { data: found } = useQuery({
    queryKey: ['trades', 'quick-jump', selectedAccountId, search],
    queryFn: ({ signal }) =>
      tradesApi.getTrades({ account_id: selectedAccountId!, search, page: 1, page_size: 6 }, signal),
    enabled: !!selectedAccountId && search.length > 0,
    placeholderData: keepPreviousData,
  });
  const trades = text.trim() && search ? (found?.trades ?? []) : [];

  // Results arrive after cmdk has settled its selection, so point it at the first one.
  const firstTradeId = trades[0]?.id;
  useEffect(() => {
    if (firstTradeId) setSelected(`trade ${firstTradeId}`);
  }, [firstTradeId, search]);

  const run = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[12vh]">
      <div className="enter-fade fixed inset-0 bg-scrim backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump"
        tabIndex={-1}
        className="enter-rise glass relative w-full max-w-xl overflow-hidden rounded-[28px] outline-none"
      >
        <Command label="Quick jump" loop value={selected} onValueChange={setSelected}>
          <div className="flex items-center gap-3 border-b border-rule px-5">
            <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
            <Command.Input
              data-autofocus
              value={text}
              onValueChange={setText}
              placeholder="Find a trade, page or action"
              className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
            />
          </div>
          <Command.List className="max-h-[min(24rem,60vh)] overflow-y-auto p-2 [scrollbar-width:thin]">
            {trades.length === 0 && (
              <Command.Empty className="px-3 py-8 text-center text-sm text-muted">
                Nothing matches “{text}”.
              </Command.Empty>
            )}
            {/* The server has already matched these, so cmdk must not filter them again. */}
            {trades.length > 0 && (
              <Command.Group heading="Trades" forceMount className={GROUP}>
                {trades.map((trade) => (
                  <Command.Item
                    key={trade.id}
                    value={`trade ${trade.id}`}
                    forceMount
                    onSelect={run(() => onSelectTrade(trade.id))}
                    className={ITEM}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {trade.symbol || `#${trade.ticket}`}
                      <span className="num ml-2 font-normal text-muted">
                        {formatDay(trade.close_time, true)}
                      </span>
                    </span>
                    <Pnl value={trade.net_pnl} className="font-semibold" />
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            <Command.Group heading="Actions" className={GROUP}>
              <Command.Item onSelect={run(() => setAddTradeModalOpen(true))} className={ITEM}>
                <Plus aria-hidden="true" /> Add a trade
              </Command.Item>
              <Command.Item onSelect={run(() => setHideAmounts(!hideAmounts))} className={ITEM}>
                {hideAmounts ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                {hideAmounts ? 'Show amounts' : 'Hide amounts'}
              </Command.Item>
            </Command.Group>
            <Command.Group heading="Go to" className={GROUP}>
              {PAGES.map(({ id, label, icon: Icon }) => (
                <Command.Item key={id} value={label} onSelect={run(() => onNavigate(id))} className={ITEM}>
                  <Icon aria-hidden="true" /> {label}
                </Command.Item>
              ))}
            </Command.Group>
            {accounts && accounts.length > 1 && (
              <Command.Group heading="Switch book" className={GROUP}>
                {accounts
                  .filter((account) => account.id !== selectedAccountId)
                  .map((account) => (
                    <Command.Item
                      key={account.id}
                      value={`book ${account.id}`}
                      keywords={[account.name]}
                      onSelect={run(() => setSelectedAccountId(account.id))}
                      className={ITEM}
                    >
                      <BookOpen aria-hidden="true" />
                      <span className="truncate">{account.name}</span>
                    </Command.Item>
                  ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
