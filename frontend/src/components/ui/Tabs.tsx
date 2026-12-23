import { useLayoutEffect, useRef } from 'react';

interface TabsProps<T extends string> {
  label: string;
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
}

/**
 * A row of view switches that scrolls sideways when it runs out of room.
 * The sliding pill follows Aceternity UI's Tabs (ui.aceternity.com/components/tabs),
 * drawn with a CSS transition so it needs no animation library.
 */
export function Tabs<T extends string>({ label, options, value, onChange }: TabsProps<T>) {
  const rowRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);

  // Put the pill under the chosen switch, and keep it there when sizes change.
  useLayoutEffect(() => {
    const row = rowRef.current;
    const pill = pillRef.current;
    const button = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !pill || !button) return;

    const place = () => {
      pill.style.width = `${button.offsetWidth}px`;
      pill.style.transform = `translateX(${button.offsetLeft}px)`;
    };
    place();
    if (row.scrollWidth > row.clientWidth) {
      row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
    }
    const observer = new ResizeObserver(place);
    observer.observe(button);
    return () => observer.disconnect();
  }, [value, options]);

  return (
    <div
      ref={rowRef}
      role="group"
      aria-label={label}
      className="relative flex w-fit max-w-full gap-0.5 ring-panel overflow-x-auto rounded-xl bg-surface p-1 [scrollbar-width:none]"
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        className="absolute inset-y-1 left-0 rounded-[12px] bg-pill shadow-(--pill-shadow) transition-[transform,width] duration-300 ease-spring"
      />
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={`relative min-h-9 shrink-0 whitespace-nowrap rounded-[12px] px-3.5 text-sm font-medium outline-offset-[-2px] transition-colors duration-150 ${
            option.id === value ? 'text-ink' : 'text-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
