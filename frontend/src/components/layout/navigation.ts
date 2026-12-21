export type NavView = 'dashboard' | 'trades' | 'analytics' | 'imports' | 'tags' | 'settings';

export type NavDestination =
  | 'dashboard'
  | 'trades'
  | 'analytics'
  | 'imports'
  | 'performance'
  | 'distribution'
  | 'recent-trades'
  | 'strategies'
  | 'tags'
  | 'settings';

export interface NavNavigateOptions {
  resetOverview?: boolean;
}

export function isTradesDestination(destination: NavDestination): boolean {
  return destination === 'trades' || destination === 'recent-trades';
}

export function isAnalyticsDestination(destination: NavDestination): boolean {
  return (
    destination === 'analytics' ||
    destination === 'performance' ||
    destination === 'distribution' ||
    destination === 'strategies'
  );
}
