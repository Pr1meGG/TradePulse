import { useEffect, useRef, useState } from 'react';
import {
  isTradesDestination,
  PRIMARY_NAV,
  type NavDestination,
  type PrimaryNavId,
} from './navigation';

interface NavLinksProps {
  label: string;
  active: NavDestination;
  tradeCount: string | null;
  className: string;
  onSelect: (id: PrimaryNavId) => void;
}

/**
 * The page links, with a highlight that slides to the current or hovered one
 * and takes that page's colour. Brought over from nitesh-portfolio's Nav.
 */
export function NavLinks({ label, active, tradeCount, className, onSelect }: NavLinksProps) {
  const [aimed, setAimed] = useState<PrimaryNavId>();
  const row = useRef<HTMLDivElement>(null);
  const target = aimed ?? PRIMARY_NAV.find(({ id }) => id === active)?.id;

  useEffect(() => {
    const list = row.current;
    if (!list || !target) return;
    const move = () => {
      const link = list.querySelector<HTMLElement>(`[data-link="${target}"]`);
      if (!link || !list.offsetWidth) return;
      const left = link.offsetLeft;
      const right = list.offsetWidth - left - link.offsetWidth;
      // The leading edge moves faster than the trailing one, so the highlight stretches on the way.
      const previous = parseFloat(list.style.getPropertyValue('--l')) || 0;
      list.dataset.heading = left > previous ? 'right' : 'left';
      list.style.setProperty('--l', `${left}px`);
      list.style.setProperty('--r', `${right}px`);
    };
    move();
    const observer = new ResizeObserver(move);
    observer.observe(list);
    return () => observer.disconnect();
  }, [target, tradeCount]);

  const cell =
    'flex min-h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 text-sm font-semibold max-md:min-h-12 lg:px-4';

  return (
    <nav aria-label={label} className={`rounded-full max-md:p-1 ${className}`}>
      <div
        ref={row}
        data-tone={target}
        onPointerLeave={() => setAimed(undefined)}
        onBlur={() => setAimed(undefined)}
        className="nav-links relative flex"
      >
        {PRIMARY_NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            data-link={item.id}
            aria-current={item.id === active ? 'page' : undefined}
            onClick={() => onSelect(item.id)}
            onPointerEnter={(event) => event.pointerType === 'mouse' && setAimed(item.id)}
            className={`${cell} text-ink-2 outline-offset-[-3px]`}
          >
            <span>{item.label}</span>
            {isTradesDestination(item.id) && tradeCount !== null && (
              <span data-testid="nav-trades-count" className="num text-xs font-medium text-muted">
                {tradeCount}
              </span>
            )}
          </button>
        ))}
        {/* The same labels in dark text on the page colour, clipped to the highlight. */}
        <div aria-hidden="true" className={`nav-light ${target ? '' : 'opacity-0'}`}>
          {PRIMARY_NAV.map((item) => (
            <span key={item.id} className={cell}>
              {item.label}
              {isTradesDestination(item.id) && tradeCount !== null && (
                <span className="num text-xs font-medium">{tradeCount}</span>
              )}
            </span>
          ))}
        </div>
      </div>
    </nav>
  );
}
