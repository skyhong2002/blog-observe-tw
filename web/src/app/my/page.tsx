import ApiKeyManager from '@/components/ApiKeyManager';
import MyTabs from '@/components/MyTabs';
import ReaderList from '@/components/ReaderList';
import { exampleUrl, loadSpec, operations } from '@/lib/openapi-spec';
import { privatePageMetadata } from '@/lib/seo';

export const metadata = privatePageMetadata('我的追蹤');

// A public GET from the generated spec for the API key curl example; the page
// itself stays a static shell and loads every private value in the browser.
function keyExample(): string {
  const example = operations(loadSpec())
    .filter((e) => e.method === 'GET' && !e.path.endsWith('openapi.json'))
    .map(exampleUrl)
    .find((url) => url !== null);
  if (!example) throw new Error('data/openapi.json has no public GET example for the API key section');
  return example;
}

export default function MyPage() {
  return (
    <div className="space-y-5 pb-8">
      <MyTabs current="follows" />
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">我的追蹤</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">管理追蹤的部落格，把閱讀清單帶回自己的閱讀器。</p>
      </header>
      {/* 個人 RSS and 匯出 OPML are downloads, offered on the follow list's own header (ReaderList). */}
      <ReaderList />
      <ApiKeyManager example={keyExample()} />
    </div>
  );
}
