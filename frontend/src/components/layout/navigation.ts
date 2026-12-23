export const PRIMARY_NAV = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'trades', label: 'Trades' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'imports', label: 'Import' },
] as const;

export type PrimaryNavId = (typeof PRIMARY_NAV)[number]['id'];
export type NavDestination = PrimaryNavId | 'tags' | 'settings';

export interface NavNavigateOptions {
  resetOverview?: boolean;
}

export function isTradesDestination(destination: NavDestination): boolean {
  return destination === 'trades';
}
