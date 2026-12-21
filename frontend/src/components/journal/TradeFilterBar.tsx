import { useId, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Download, Search, SlidersHorizontal, X } from 'lucide-react';
import { tagsApi } from '../../api/tagsApi';
import { tradesApi } from '../../api/tradesApi';
import type { ResultFilterValue, TradeFilterState } from '../../types/trade';
import { Button } from '../ui/Button';

const dateOptions = [
  { value: 'ALL', label: 'All dates' },
  { value: '7D', label: 'Last 7 days', days: 7 },
  { value: '30D', label: 'Last 30 days', days: 30 },
  { value: '90D', label: 'Last 90 days', days: 90 },
  { value: 'YTD', label: 'Year to date' },
] as const;

type DatePreset = (typeof dateOptions)[number];
type AppliedPreset = { preset: DatePreset; start: string; end: string };

const UTC_END_OF_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}T23:59:59(?:\.999(?:999)?)?Z$/;

function toUtcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toUtcStartOfDay(dateStr: string): string {
  return `${dateStr}T00:00:00.000Z`;
}

function toUtcEndOfDay(dateStr: string): string {
  return `${dateStr}T23:59:59.999999Z`;
}

function presetStart(preset: DatePreset, end: Date): string | undefined {
  if (preset.value === 'ALL') return undefined;
  if (preset.value === 'YTD') return toUtcStartOfDay(`${end.getUTCFullYear()}-01-01`);

  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - (preset.days - 1));
  return toUtcStartOfDay(toUtcDateString(start));
}

function describeDateRange(
  { start_date, end_date }: TradeFilterState,
  appliedPreset?: AppliedPreset
): { value: DatePreset['value'] | 'CUSTOM'; label?: string } {
  if (!start_date && !end_date) return { value: 'ALL' };
  if (!start_date) return { value: 'CUSTOM', label: `Through ${end_date?.slice(0, 10)}` };
  if (!end_date) return { value: 'CUSTOM', label: `Since ${start_date.slice(0, 10)}` };

  if (appliedPreset?.start === start_date && appliedPreset.end === end_date) {
    return appliedPreset.preset;
  }

  const now = new Date();
  const today = toUtcDateString(now);
  if (end_date.slice(0, 10) === today && UTC_END_OF_DAY_PATTERN.test(end_date)) {
    const preset = dateOptions.find((option) => presetStart(option, now) === start_date);
    if (preset) return preset;
  }
  return { value: 'CUSTOM', label: `${start_date.slice(0, 10)} – ${end_date.slice(0, 10)}` };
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

const fieldClass =
  'h-9 w-full min-w-0 rounded-md border border-[#2A364F] bg-[#080B11] text-xs text-slate-200 scheme-dark focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-400';
const selectClass = `${fieldClass} truncate pl-2.5 pr-6`;

interface TradeFilterBarProps {
  accountId: string;
  filters: TradeFilterState;
  onFilterChange: (updates: Partial<TradeFilterState>) => void;
  onResetFilters: () => void;
  onExportCsv: () => void;
  isExporting?: boolean;
  exportDisabled?: boolean;
}

export function TradeFilterBar({
  accountId,
  filters,
  onFilterChange,
  onResetFilters,
  onExportCsv,
  isExporting = false,
  exportDisabled = false,
}: TradeFilterBarProps) {
  const filterOptionsId = useId();
  const strategyErrorId = useId();
  const tagErrorId = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [appliedPreset, setAppliedPreset] = useState<AppliedPreset>();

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
    queryKey: ['trades', 'strategies', accountId, filters.exclude_demo ?? false],
    queryFn: ({ signal }) => tradesApi.getStrategies(accountId, filters.exclude_demo, signal),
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

  const dateRange = describeDateRange(filters, appliedPreset);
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
    clear: Partial<TradeFilterState>;
  }> = [
    { name: 'search', label: filters.search?.trim() || undefined, clear: { search: undefined } },
    { name: 'date range', label: dateRange.label, clear: { start_date: undefined, end_date: undefined } },
    { name: 'side', label: filters.trade_type ? sideLabels[filters.trade_type] : undefined, clear: { trade_type: undefined } },
    { name: 'result', label: filters.result ? resultLabels[filters.result] : undefined, clear: { result: undefined } },
    { name: 'strategy', label: filters.strategy?.trim() || undefined, clear: { strategy: undefined } },
    { name: 'tag', label: filters.tag_id ? (selectedTag?.name || missingTagLabel) : undefined, clear: { tag_id: undefined } },
    { name: 'symbol', label: filters.symbol?.trim() || undefined, clear: { symbol: undefined } },
  ];

  const activeFilters = filterCandidates.filter(
    (filter): filter is { name: string; label: string; clear: Partial<TradeFilterState> } =>
      Boolean(filter.label)
  );

  const changeFilters = (updates: Partial<TradeFilterState>) => onFilterChange({ ...updates, page: 1 });

  const handlePresetDate = (value: string) => {
    const preset = dateOptions.find((option) => option.value === value);
    if (!preset) return;

    const now = new Date();
    const start = presetStart(preset, now);
    const end = start ? toUtcEndOfDay(toUtcDateString(now)) : undefined;
    setAppliedPreset(start && end ? { preset, start, end } : undefined);
    changeFilters({ start_date: start, end_date: end });
  };

  const handleStartDateChange = (value: string) => {
    setAppliedPreset(undefined);
    changeFilters({ start_date: value ? toUtcStartOfDay(value) : undefined });
  };

  const handleEndDateChange = (value: string) => {
    setAppliedPreset(undefined);
    changeFilters({ end_date: value ? toUtcEndOfDay(value) : undefined });
  };

  const startDateValue = filters.start_date ? filters.start_date.slice(0, 10) : '';
  const endDateValue = filters.end_date ? filters.end_date.slice(0, 10) : '';

  return (
    <section
      aria-label="Trade filters"
      className={`${
        filtersOpen
          ? 'static md:sticky md:top-[var(--app-header-height,3.5rem)]'
          : 'sticky top-[var(--app-header-height,3.5rem)]'
      } z-20 min-w-0 rounded-lg border border-[#27344A] bg-[#0F1420] p-2 shadow-md shadow-black/30 sm:p-2.5`}
    >
      <div className="grid grid-cols-2 items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_8rem_auto_auto] sm:gap-2">
        <div className="relative col-span-full sm:col-span-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <input
            ref={searchInput}
            type="text"
            aria-label="Search trades"
            placeholder="Search symbol, ticket, strategy, result, notes…"
            value={filters.search || ''}
            onChange={(event) => changeFilters({ search: event.target.value || undefined })}
            className={`${fieldClass} pl-8 pr-2 placeholder:text-slate-400`}
          />
        </div>

        <select
          aria-label="Date range"
          value={dateRange.value}
          onChange={(event) => handlePresetDate(event.target.value)}
          className={`${selectClass} col-span-full sm:col-span-1`}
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
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={filtersOpen}
          aria-controls={filterOptionsId}
          onClick={() => setFiltersOpen((open) => !open)}
          className="h-9 min-w-0 justify-center whitespace-nowrap"
          leftIcon={<SlidersHorizontal aria-hidden="true" className="size-3.5 text-slate-400" />}
          rightIcon={<ChevronDown aria-hidden="true" className={`hidden size-3 text-slate-400 sm:block ${filtersOpen ? 'rotate-180' : ''}`} />}
        >
          Filters
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          isLoading={isExporting}
          disabled={exportDisabled || isExporting}
          onClick={onExportCsv}
          title={
            exportDisabled
              ? 'Wait for the current ledger page to finish loading before exporting'
              : 'Download CSV for the current visible ledger page'
          }
          className="h-9 min-w-0 justify-center whitespace-nowrap"
          leftIcon={<Download aria-hidden="true" className="size-3.5 text-blue-400" />}
        >
          {isExporting ? 'Exporting' : 'Export CSV'}
        </Button>
      </div>

      <div
        id={filterOptionsId}
        hidden={!filtersOpen}
        className="mt-2 grid grid-cols-2 gap-1.5 border-t border-[#1E2638] pt-2 sm:grid-cols-3 sm:gap-2 lg:grid-cols-4"
      >
        <label className="block min-w-0">
          <span className="mb-1 block text-xs text-slate-400">Result</span>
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
            <span className="mb-1 block text-xs text-slate-400">Strategy</span>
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
            <p id={strategyErrorId} role="alert" className="mt-0.5 block text-[10px] text-rose-400">
              Strategies unavailable
            </p>
          )}
        </div>

        <label className="block min-w-0">
          <span className="mb-1 block text-xs text-slate-400">Side</span>
          <select
            value={filters.trade_type || ''}
            onChange={(event) =>
              changeFilters({
                trade_type: (event.target.value || undefined) as TradeFilterState['trade_type'],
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
          <span className="mb-1 block text-xs text-slate-400">Symbol</span>
          <input
            type="text"
            placeholder="e.g. XAUUSD"
            value={filters.symbol || ''}
            onChange={(event) =>
              changeFilters({
                symbol: event.target.value ? event.target.value.toUpperCase() : undefined,
              })
            }
            className={`${fieldClass} px-2.5 uppercase placeholder:normal-case placeholder:text-slate-500`}
          />
        </label>

        <div className="col-span-full min-w-0 sm:col-span-1 lg:col-span-2">
          <label className="block min-w-0">
            <span className="mb-1 block text-xs text-slate-400">Tag</span>
            <select
              value={filters.tag_id || ''}
              aria-describedby={isTagsError ? tagErrorId : undefined}
              onChange={(event) => changeFilters({ tag_id: event.target.value || undefined })}
              className={selectClass}
            >
              <option value="">
                {isTagsLoading && tags.length === 0 ? 'Loading…' : 'All tags'}
              </option>
              {filters.tag_id && !selectedTag && (
                <option value={filters.tag_id}>{missingTagLabel}</option>
              )}
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
          </label>
          {isTagsError && (
            <p id={tagErrorId} role="alert" className="mt-0.5 block text-[10px] text-rose-400">
              Tags unavailable
            </p>
          )}
        </div>

        <label className="col-span-full block min-w-0 min-[380px]:col-span-1">
          <span className="mb-1 block text-xs text-slate-400">From date</span>
          <input
            type="date"
            value={startDateValue}
            max={endDateValue || undefined}
            onChange={(event) => handleStartDateChange(event.target.value)}
            className={`${fieldClass} px-2`}
          />
        </label>

        <label className="col-span-full block min-w-0 min-[380px]:col-span-1">
          <span className="mb-1 block text-xs text-slate-400">To date</span>
          <input
            type="date"
            value={endDateValue}
            min={startDateValue || undefined}
            onChange={(event) => handleEndDateChange(event.target.value)}
            className={`${fieldClass} px-2`}
          />
        </label>
      </div>

      {activeFilters.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#1E2638] pt-2">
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
              className="inline-flex min-h-7 min-w-0 max-w-full items-center gap-1.5 rounded-md border border-[#2A4163] bg-[#15223A] px-2 text-xs text-blue-200 hover:bg-[#1C3152] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-400 sm:max-w-60"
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
            className="min-h-7"
          >
            Reset filters
          </Button>
        </div>
      )}
    </section>
  );
}
