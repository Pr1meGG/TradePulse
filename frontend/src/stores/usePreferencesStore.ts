import { create } from 'zustand';
import { setAmountsHidden } from '../utils/formatters';

export const START_PANELS = [
  { id: 'equity', label: 'Equity' },
  { id: 'exits', label: 'Results' },
  { id: 'strategies', label: 'Strategies' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'latest', label: 'Latest trades' },
] as const;

export type DashboardPanel = (typeof START_PANELS)[number]['id'];

const STORAGE_KEY = 'tradepulse-start-panel';

const HIDE_KEY = 'tradepulse-hide-amounts';

const readHideAmounts = (): boolean => {
  try {
    return localStorage.getItem(HIDE_KEY) === 'true';
  } catch {
    return false;
  }
};

const readStartPanel = (): DashboardPanel => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return START_PANELS.find((panel) => panel.id === stored)?.id ?? 'equity';
  } catch {
    return 'equity';
  }
};

interface PreferencesState {
  startPanel: DashboardPanel;
  setStartPanel: (panel: DashboardPanel) => void;
  hideAmounts: boolean;
  setHideAmounts: (hidden: boolean) => void;
}

export const usePreferencesStore = create<PreferencesState>((set) => ({
  startPanel: readStartPanel(),
  setStartPanel: (startPanel) => {
    try {
      localStorage.setItem(STORAGE_KEY, startPanel);
    } catch {
      // Storage can be blocked; the choice still applies for this visit.
    }
    set({ startPanel });
  },
  hideAmounts: readHideAmounts(),
  setHideAmounts: (hideAmounts) => {
    try {
      localStorage.setItem(HIDE_KEY, String(hideAmounts));
    } catch {
      // Storage can be blocked; the choice still applies for this visit.
    }
    setAmountsHidden(hideAmounts);
    set({ hideAmounts });
  },
}));

setAmountsHidden(usePreferencesStore.getState().hideAmounts);
