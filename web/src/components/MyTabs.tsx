import SectionTabs from './SectionTabs';

/** The reader's own two pages; before, 我的網站 was only reachable from the account menu. */
export default function MyTabs({ current }: { current: 'follows' | 'sites' }) {
  return (
    <SectionTabs
      label="我的"
      tabs={[
        { href: '/my/', label: '我的追蹤', current: current === 'follows' },
        { href: '/my/sites/', label: '我的網站', current: current === 'sites' },
      ]}
    />
  );
}
