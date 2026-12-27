'use client';

import { useEffect } from 'react';
import Link from './NoPrefetchLink';

function revealMethod(targetId: string) {
  const target = document.getElementById(targetId);
  const block = target?.closest('details');
  if (block) block.open = true;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView();
}

export default function MethodLink({ label = '資料來源與計算方式', targetId = 'method' }: { label?: string; targetId?: string }) {
  // FooterMethod handles #method on load. Search coverage arrives later, after the query resolves.
  useEffect(() => {
    if (targetId !== 'method' && window.location.hash === `#${targetId}`) revealMethod(targetId);
  }, [targetId]);
  return (
    <Link
      href={`#${targetId}`}
      scroll={false}
      onClick={() => revealMethod(targetId)}
      className="hover:text-brand-700 hover:underline dark:hover:text-brand-400"
    >
      {label} ⓘ
    </Link>
  );
}
