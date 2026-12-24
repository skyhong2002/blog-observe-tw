'use client';

import { type ReactNode, useEffect, useRef } from 'react';

/** Phones: one line that scrolls sideways and fades at the right edge, so a cut-off chip reads as "more this way". */
export const chipRowClass =
  'max-sm:-mx-4 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-4 max-sm:pr-10 max-sm:[&>*]:shrink-0 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]';

/** A chip row that starts at its current choice: a filter in force is never off-screen. */
export default function ChipRow({
  label,
  current,
  className,
  children,
}: {
  label: string;
  current: string;
  className: string;
  children: ReactNode;
}) {
  const row = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `current` is what moves the row.
  useEffect(() => {
    const nav = row.current;
    const chip = nav?.querySelector<HTMLElement>('[aria-current]');
    if (!nav || !chip || nav.scrollWidth <= nav.clientWidth) return;
    const box = nav.getBoundingClientRect();
    const at = chip.getBoundingClientRect();
    // Only the row moves, never the page (scrollIntoView could).
    if (at.left < box.left || at.right > box.right - 40) nav.scrollLeft += at.left - box.left - 56;
  }, [current]);
  return (
    <nav ref={row} aria-label={label} className={`${className} ${chipRowClass}`}>
      {children}
    </nav>
  );
}
