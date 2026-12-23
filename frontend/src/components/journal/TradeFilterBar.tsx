import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Download, Search, SlidersHorizontal, X } from 'lucide-react';
import { tagsApi } from '../../api/tagsApi';
import { tradesApi } from '../../api/tradesApi';
import type { ResultFilterValue, TradeFilters } from '../../types/trade';
import { Button } from '../ui/Button';
import { formatDay, zonedDay, zonedDayRange } from '../../utils/formatters';

const dateOptions = [
  { value: 'ALL', label: 'All dates' },
  { value: '7D', label: 'Last 7 days', days: 7 },
  { value: '30D', label: 'Last 30 days', days: 30 },
  { value: '90D', label: 'Last 90 days', days: 90 },
  { value: 'YTD', label: 'Year to date' },
] as const;

type DatePreset = (typeof dateOptions)[number];
type FilterUpdate = TradeFilters & { page?: number };
type AppliedPreset = { preset: DatePreset; start: string; end: string };

/** Half-typed years ("0002") are kept as written, so typing a date is never interrupted. */
const isHalfTyped = (date: string) => date < '1970';

const dayStart = (date: string, timezone: string) =>
  isHalfTyped(date) ? `${date}T00:00:00.000Z` : zonedDayRange(date, timezone).start;

const dayEnd = (date: string, timezone: string) =>
  isHalfTyped(date) ? `${date}T23:59:59.999999Z` : zonedDayRange(date, timezone).end;

const dayOf = (instant: string, timezone: string) =>
  isHalfTyped(instant) ? instant.slice(0, 10) : zonedDay(instant, timezone);

/** A preset's bounds, counted in days of the book's timezone. */
function presetRange(preset: DatePreset, timezone: string): { start: string; end: string } | undefined {
  if (preset.value === 'ALL') return undefined;
  const today = zonedDay(new Date(), timezone);
  const first =
    preset.value === 'YTD'
      ? `${today.slice(0, 4)}-01-01`
      : new Date(Date.parse(`${today}T00:00:00Z`) - (preset.days - 1) * 86_400_000)
          .toISOString()
          .slice(0, 10);
  return { start: dayStart(first, timezone), end: dayEnd(today, timezone) };
}

function describeDateRange(
  { start_date, end_date, day }: TradeFilters,
  timezone: string,
  appliedPreset?: AppliedPreset
): { value: DatePreset['value'] | 'CUSTOM'; label?: string } {
  if (day) return { value: 'CUSTOM', label: formatDay(`${day}T12:00:00`, true) };
  if (!start_date && !end_date) return { value: 'ALL' };
  if (!start_date) return { value: 'CUSTOM', label: `Through ${dayOf(end_date!, timezone)}` };
  if (!end_date) return { value: 'CUSTOM', label: `Since ${dayOf(start_date, timezone)}` };

  if (appliedPreset?.start === start_date && appliedPreset.end === end_date) {
    return appliedPreset.preset;
  }
  const preset = dateOptions.find((option) => {
    const range = presetRange(option, timezone);
    return range?.start === start_date && range.end === end_date;
  });
  return (
    preset ?? {
      value: 'CUSTOM',
      label: `${dayOf(start_date, timezone)} – ${dayOf(end_date, timezone)}`,
    }
  );
}

const resultOptions: ReadonlyArray<{ value: ResultFilterValue; label: string }> = [
  { value: 'TP', label: 'TP' },
  { value: 'SL', label: 'SL' },
  { value: 'TRAILING_SL', label: 'Trailing SL' },
  { value: 'MANUAL_CLOSE', label: 'Manual close' },
  { value: 'UNCLASSIFIED', label: 'Unclassified' },
];

const resultLabels: Record<ResultFilterValue, string> = {
  TP: 'TP',
  SL: 'SL',
  TRAILING_SL: 'Trailing SL',
  MANUAL_CLOSE: 'Manual close',
  UNCLASSIFIED: 'Unclassified',
};

const sideLabels: Record<'BUY' | 'SELL', string> = {
  BUY: 'Long',
  SELL: 'Short',
};

const fieldClass = 'field h-10 py-0 text-sm';
const selectClass = `${fieldClass} truncate`;

interface TradeFilterBarProps {
  accountId: string;
  filters: TradeFilters;
  /** The book's timezone. Days start and end by its clock. */
  timezone?: string;
  onFilterChange: (updates: FilterUpdate) => void;
  onResetFilters: () => void;
  /** Only the ledger can export. */
  exportCsv?: { onClick: () => void; isExporting: boolean; disabled: boolean };
}

export function TradeFilterBar({
  accountId,
  filters,
  timezone = 'UTC',
  onFilterChange,
  onResetFilters,
  exportCsv,
}: TradeFilterBarProps) {
  const filterOptionsId = useId();
  const strategyErrorId = useId();
  const tagErrorId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [appliedPreset, setAppliedPreset] = useState<AppliedPreset>();
  const bar = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  // The options lie over the page, so a tap elsewhere or Escape puts them away.
  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!bar.current?.contains(event.target as Node)) setFiltersOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setFiltersOpen(false);
      toggle.current?.focus();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [filtersOpen]);

  const {
    data: rawTags,
    isLoading: isTagsLoading,
    isError: isTagsError,
  } = useQuery({
    queryKey: ['tags', accountId],
    queryFn: () => tagsApi.getTags(accountId),
    enabled: !!accountId,
  });

  const {
    data: rawStrategies,
    isLoading: isStrategiesLoading,
    isError: isStrategiesError,
  } = useQuery({
    queryKey: ['trades', 'strategies', accountId, false],
    queryFn: ({ signal }) => tradesApi.getStrategies(accountId, undefined, signal),
    enabled: !!accountId,
  });

  const tags = useMemo(() => {
    if (!rawTags) return [];
    return rawTags.filter((tag) => !tag.account_id || tag.account_id === accountId);
  }, [rawTags, accountId]);

  const strategies = useMemo(() => {
    if (!rawStrategies) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of rawStrategies) {
      const cleaned = raw?.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(cleaned);
      }
    }
    return list;
  }, [rawStrategies]);

  const tagGroups = [
    { label: 'Habits', items: tags.filter((tag) => tag.kind === 'HABIT') },
    { label: 'Tags', items: tags.filter((tag) => tag.kind !== 'HABIT') },
  ].filter((group) => group.items.length > 0);

  const dateRange = describeDateRange(filters, timezone, appliedPreset);
  const selectedTag = tags.find((tag) => tag.id === filters.tag_id);
  const hasSelectedStrategy =
    !!filters.strategy &&
    strategies.some((strategy) => strategy.toLowerCase() === filters.strategy?.trim().toLowerCase());

  const missingTagLabel = isTagsLoading
    ? 'Loading tag…'
    : isTagsError
      ? 'Selected tag'
      : 'Unknown tag';

  const filterCandidates: Array<{
    name: string;
    label: string | undefined;
    clear: FilterUpdate;
  }> = [
    { name: 'search', label: filters.search?.trim() || undefined, clear: { search: undefined } },
    { name: 'date range', label: dateRange.label, clear: { start_date: undefined, end_date: undefined, day: undefined } },
    { name: 'side', label: filters.trade_type ? sideLabels[filters.trade_type] : undefined, clear: { trade_type: undefined } },
    { name: 'result', label: filters.result ? resultLabels[filters.result] : undefined, clear: { result: undefined } },
    { name: 'strategy', label: filters.strategy?.trim() || undefined, clear: { strategy: undefined } },
    { name: 'tag', label: filters.tag_id ? (selectedTag?.name || missingTagLabel) : undefined, clear: { tag_id: undefined } },
    { name: 'symbol', label: filters.symbol?.trim() || undefined, clear: { symbol: undefined } },
  ];

  const activeFilters = filterCandidates.filter(
    (filter): filter is { name: string; label: string; clear: FilterUpdate } =>
      Boolean(filter.label)
  );

  const changeFilters = (updates: FilterUpdate) => onFilterChange({ ...updates, page: 1 });

  const handlePresetDate = (value: string) => {
    const preset = dateOptions.find((option) => option.value === value);
    if (!preset) return;

    const range = presetRange(preset, timezone);
    setAppliedPreset(range && { preset, ...range });
    changeFilters({ start_date: range?.start, end_date: range?.end, day: undefined });
  };

  const handleStartDateChange = (value: string) => {
    setAppliedPreset(undefined);
    changeFilters({
      start_date: value ? dayStart(value, timezone) : undefined,
      ...(filters.day ? { end_date: dayEnd(filters.day, timezone), day: undefined } : {}),
    });
  };

  const handleEndDateChange = (value: string) => {
    setAppliedPreset(undefined);
    changeFilters({
      end_date: value ? dayEnd(value, timezone) : undefined,
      ...(filters.day ? { start_date: dayStart(filters.day, timezone), day: undefined } : {}),
    });
  };

  const startDateValue = filters.day ?? (filters.start_date ? dayOf(filters.start_date, timezone) : '');
  const endDateValue = filters.day ?? (filters.end_date ? dayOf(filters.end_date, timezone) : '');

  return (
    <section
      ref={bar}
      aria-label="Trade filters"
      className="card sticky top-[var(--app-header-height,3.5rem)] z-20 min-w-0 rounded-xl bg-surface p-2 lg:flex-1 fit:relative fit:top-0 fit:bg-transparent fit:p-0 fit:shadow-none"
    >
      <div
        className={`grid grid-cols-2 items-center gap-2 ${
          exportCsv
            ? 'sm:grid-cols-[minmax(0,1fr)_9.5rem_auto_auto]'
            : 'sm:grid-cols-[minmax(0,1fr)_9.5rem_auto]'
        }`}
      >
        {/* On a phone the search belongs to the ledger, so figures start higher elsewhere. */}
        <div className={`relative col-span-full sm:col-span-1 ${exportCsv ? '' : 'max-sm:hidden'}`}>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            ref={searchInput}
            type="text"
            aria-label="Search trades"
            placeholder="Search symbol, ticket, strategy, result, notes…"
            value={filters.search || ''}
            onChange={(event) => changeFilters({ search: event.target.value || undefined })}
            className={`${fieldClass} !pl-9`}
          />
        </div>

        <select
          aria-label="Date range"
          value={dateRange.value}
          onChange={(event) => handlePresetDate(event.target.value)}
          className={`${selectClass} ${exportCsv ? 'col-span-full sm:col-span-1' : ''}`}
        >
          {dateOptions.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          {dateRange.value === 'CUSTOM' && (
            <option value="CUSTOM" disabled>
              Custom range
            </option>
          )}
        </select>

        <Button
          ref={toggle}
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={filtersOpen}
          aria-controls={filterOptionsId}
          onClick={() => setFiltersOpen((open) => !open)}
          className="h-10 min-w-0 justify-center whitespace-nowrap"
          leftIcon={<SlidersHorizontal aria-hidden="true" className="size-4 text-muted" />}
          rightIcon={<ChevronDown aria-hidden="true" className={`hidden size-3 text-muted sm:block ${filtersOpen ? 'rotate-180' : ''}`} />}
        >
          Filters
        </Button>
        {exportCsv && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={exportCsv.isExporting}
            disabled={exportCsv.disabled || exportCsv.isExporting}
            onClick={exportCsv.onClick}
            title={
              exportCsv.disabled
                ? 'Wait for the trades to finish loading'
                : 'Save every trade that matches these filters'
            }
            className="h-10 min-w-0 justify-center whitespace-nowrap"
            leftIcon={<Download aria-hidden="true" className="size-4 text-muted" />}
          >
            {exportCsv.isExporting ? 'Exporting' : 'Export CSV'}
          </Button>
        )}
      </div>

      <div
        id={filterOptionsId}
        hidden={!filtersOpen}
        className="glass enter-fade absolute inset-x-0 top-full z-10 mt-2 grid grid-cols-2 gap-2 rounded-xl p-3 sm:grid-cols-3 xl:grid-cols-7"
      >
        <label className="block min-w-0">
          <span className="mb-1 block text-xs text-muted">Result</span>
          <select
            value={filters.result || ''}
            onChange={(event) =>
              changeFilters({
                result: (event.target.value || undefined) as ResultFilterValue | undefined,
              })
            }
            className={selectClass}
          >
            <option value="">All results</option>
            {resultOptions.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <div className="min-w-0">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs text-muted">Strategy</span>
            <select
              value={filters.strategy || ''}
              aria-describedby={isStrategiesError ? strategyErrorId : undefined}
              onChange={(event) => changeFilters({ strategy: event.target.value || undefined })}
              className={selectClass}
            >
              <option value="">
                {isStrategiesLoading && strategies.length === 0 ? 'Loading…' : 'All strategies'}
              </option>
              {filters.strategy && !hasSelectedStrategy && (
                <option value={filters.strategy}>{filters.strategy}</option>
              )}
              {strategies.map((strategy) => (
                <option key={strategy} value={strategy}>
                  {strategy}
                </option>
              ))}
            </select>
          </label>
          {isStrategiesError && (
            <p id={strategyErrorId} role="alert" className="mt-0.5 block text-xs text-loss">
              Strategies unavailable
            </p>
          )}
        </div>

        <label className="block min-w-0">
          <span className="mb-1 block text-xs text-muted">Side</span>
          <select
            value={filters.trade_type || ''}
            onChange={(event) =>
              changeFilters({
                trade_type: (event.target.value || undefined) as TradeFilters['trade_type'],
              })
            }
            className={selectClass}
          >
            <option value="">All sides</option>
            <option value="BUY">Long</option>
            <option value="SELL">Short</option>
          </select>
        </label>

        <label className="block min-w-0">
          <span className="mb-1 block text-xs text-muted">Symbol</span>
          <input
            type="text"
            placeholder="e.g. RELIANCE"
            value={filters.symbol || ''}
            onChange={(event) =>
              changeFilters({
                symbol: event.target.value ? event.target.value.toUpperCase() : undefined,
              })
            }
            className={`${fieldClass} uppercase placeholder:normal-case`}
          />
        </label>

        <div className="col-span-full min-w-0 sm:col-span-1">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs text-muted">Habit or tag</span>
            <select
              value={filters.tag_id || ''}
              aria-describedby={isTagsError ? tagErrorId : undefined}
              onChange={(event) => changeFilters({ tag_id: event.target.value || undefined })}
              className={selectClass}
            >
              <option value="">
                {isTagsLoading && tags.length === 0 ? 'Loading…' : 'All habits and tags'}
              </option>
              {filters.tag_id && !selectedTag && (
                <option value={filters.tag_id}>{missingTagLabel}</option>
              )}
              {tagGroups.map(({ label, items }) => (
                <optgroup key={label} label={label}>
                  {items.map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      {tag.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {isTagsError && (
            <p id={tagErrorId} role="alert" className="mt-0.5 block text-xs text-loss">
              Tags unavailable
            </p>
          )}
        </div>

        <label className="col-span-full block min-w-0 min-[380px]:col-span-1">
          <span className="mb-1 block text-xs text-muted">From date</span>
          <input
            type="date"
            value={startDateValue}
            max={endDateValue || undefined}
            onChange={(event) => handleStartDateChange(event.target.value)}
            className={fieldClass}
          />
        </label>

        <label className="col-span-full block min-w-0 min-[380px]:col-span-1">
          <span className="mb-1 block text-xs text-muted">To date</span>
          <input
            type="date"
            value={endDateValue}
            min={startDateValue || undefined}
            onChange={(event) => handleEndDateChange(event.target.value)}
            className={fieldClass}
          />
        </label>
      </div>

      {activeFilters.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {activeFilters.map(({ name, label, clear }) => (
            <button
              key={name}
              type="button"
              aria-label={`${label}, remove ${name} filter`}
              title={label}
              onClick={() => {
                if (name === 'date range') setAppliedPreset(undefined);
                changeFilters(clear);
                searchInput.current?.focus({ preventScroll: true });
              }}
              className="inline-flex min-h-8 min-w-0 max-w-full items-center gap-1.5 rounded-md bg-accent-soft px-2.5 text-sm font-medium text-link transition-colors hover:bg-rule sm:max-w-60"
            >
              <span className="truncate">{label}</span>
              <X aria-hidden="true" className="size-3 shrink-0" />
            </button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setAppliedPreset(undefined);
              onResetFilters();
              searchInput.current?.focus({ preventScroll: true });
            }}
            className="min-h-8"
          >
            Reset filters
          </Button>
        </div>
      )}
    </section>
  );
}
