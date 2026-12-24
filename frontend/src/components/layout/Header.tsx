import { forwardRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Plus, Settings } from 'lucide-react';
import { analyticsApi } from '../../api/analyticsApi';
import { useAccountStore } from '../../stores/useAccountStore';
import { usePreferencesStore } from '../../stores/usePreferencesStore';
import { useSession } from '../session/useSession';
import { Button } from '../ui/Button';
import { BrandMark } from './BrandMark';
import { NavLinks } from './NavLinks';
import type { NavDestination, NavNavigateOptions, PrimaryNavId } from './navigation';

interface HeaderProps {
  activeDestination: NavDestination;
  onNavigate: (destination: NavDestination, options?: NavNavigateOptions) => void;
}

const ICON_BUTTON =
  'size-10 shrink-0 items-center justify-center rounded-lg outline-offset-[-3px] transition-colors';

/** One floating bar: home, the pages, and what you can do. */
export const Header = forwardRef<HTMLElement, HeaderProps>(function Header(
  { activeDestination, onNavigate },
  ref
) {
  const { selectedAccountId, setAddTradeModalOpen, setCreateAccountModalOpen } =
    useAccountStore();
  const { hideAmounts, setHideAmounts } = usePreferencesStore();

  // Shares the DashboardView query key so counts stay live after any trade mutation/import/account switch
  const { data: summary } = useQuery({
    queryKey: ['analytics', 'summary', selectedAccountId],
    queryFn: () => (selectedAccountId ? analyticsApi.getSummary(selectedAccountId) : null),
    enabled: !!selectedAccountId,
  });

  const isDemo = useSession()?.mode === 'demo';
  const total = selectedAccountId ? summary?.total_trades : undefined;
  const tradeCount =
    typeof total === 'number' ? (total > 9999 ? '9999+' : total.toLocaleString('en-IN')) : null;

  const isSettings = activeDestination === 'settings' || activeDestination === 'tags';
  const goTo = (id: PrimaryNavId) =>
    id === 'dashboard' ? onNavigate(id, { resetOverview: true }) : onNavigate(id);

  const AmountsIcon = hideAmounts ? EyeOff : Eye;

  return (
    <header
      ref={ref}
      className="pointer-events-none sticky top-0 z-30 w-full shrink-0 text-ink"
    >
      <div className="mx-auto max-w-[90rem] px-3 pb-2 pt-3 sm:px-4 md:px-6">
      <div className="nav-pill pointer-events-auto relative flex h-14 items-center justify-between gap-2 rounded-2xl p-2 md:grid md:grid-cols-[1fr_auto_1fr]">
        <button
          type="button"
          onClick={() => goTo('dashboard')}
          aria-label={`TradePulse${isDemo ? ' demo' : ''}, go to the dashboard`}
          className="flex h-10 shrink-0 items-center gap-2.5 justify-self-start rounded-full px-1 text-[1.0625rem] font-bold leading-none tracking-tight lg:pr-3"
        >
          <BrandMark />
          <span className="hidden lg:inline">TradePulse</span>
          {isDemo && (
            <span className="rounded-md bg-warn-soft px-1.5 py-1 text-xs font-semibold tracking-normal text-warn" title="Made-up trades. Changes are not saved.">
              Demo
            </span>
          )}
        </button>

        <NavLinks
          label="Primary navigation"
          active={activeDestination}
          tradeCount={tradeCount}
          onSelect={goTo}
          className="hidden md:block"
        />

        <div className="flex min-w-0 items-center gap-0.5 md:justify-self-end">
          <Button
            type="button"
            variant="primary"
            // A trade needs a book to go in, so the first press makes one.
            onClick={() => (selectedAccountId ? setAddTradeModalOpen(true) : setCreateAccountModalOpen(true))}
            disabled={isDemo}
            title={isDemo ? 'The demo is read-only' : undefined}
            leftIcon={<Plus className="size-4 shrink-0" aria-hidden="true" />}
            aria-label="Add Trade"
            className="shrink-0 whitespace-nowrap rounded-lg! px-3.5!"
          >
            Trade
          </Button>
          <button
            type="button"
            onClick={() => setHideAmounts(!hideAmounts)}
            aria-label="Hide amounts"
            aria-pressed={hideAmounts}
            title={hideAmounts ? 'Show amounts' : 'Hide amounts'}
            className={`${ICON_BUTTON} hidden hover:bg-hover hover:text-ink lg:flex ${
              hideAmounts ? 'text-ink' : 'text-muted'
            }`}
          >
            <AmountsIcon className="size-[1.125rem]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Settings"
            aria-current={isSettings ? 'page' : undefined}
            className={`${ICON_BUTTON} group flex ${
              isSettings ? 'bg-ink text-canvas' : 'text-muted hover:bg-hover hover:text-ink'
            }`}
          >
            <Settings
              className="size-[1.125rem] transition-transform duration-500 group-hover:rotate-90"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
      </div>

      {/* On phones the links sit at the bottom, under the thumb. */}
      <NavLinks
        label="Mobile primary navigation"
        active={activeDestination}
        tradeCount={tradeCount}
        onSelect={goTo}
        className="nav-pill pointer-events-auto fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
      />
    </header>
  );
});
