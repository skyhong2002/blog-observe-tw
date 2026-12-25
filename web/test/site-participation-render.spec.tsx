import { renderToString } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import LoginError from '../src/app/login/LoginError';
import { ClaimInstructions, challengeOf, offersOf, type SiteRow, siteState } from '../src/components/SiteParticipation';

vi.mock('next/navigation', () => ({ usePathname: () => '/my/sites/', useSearchParams: () => new URLSearchParams('error=failed') }));

test('verification instructions display the token as text, never an active head tag', () => {
  const challenge = {
    id: 1,
    home: 'https://example.test/',
    method: 'meta',
    token: 'wt_test',
    marker: '<meta name="weblog-verification" content="wt_test">',
    fileUrl: null,
    expiresAt: '2026-10-29T00:00:00Z',
  };
  const html = renderToString(<ClaimInstructions challenge={challenge} busy={false} onVerify={() => {}} />);
  expect(html).toContain('&lt;meta');
  expect(html).not.toContain('<meta name="weblog-verification"');
  expect(html).toContain('我已發布，驗證網站');
  expect(html).toContain('不包含帳號或 Email');
});
test('file and about proofs have distinct instructions and busy verification cannot be submitted again', () => {
  const base = {
    id: 1,
    home: 'https://example.test/blog/',
    token: 'wt_test',
    marker: 'weblog-verification: wt_test',
    expiresAt: '2026-10-29T00:00:00Z',
  };
  const file = renderToString(
    <ClaimInstructions
      challenge={{ ...base, method: 'file', fileUrl: `${base.home}weblog-verification-wt_test.txt` }}
      busy
      onVerify={() => {}}
    />,
  );
  expect(file).toContain('檔案網址：');
  expect(file).toContain('https://example.test/blog/weblog-verification-wt_test.txt');
  expect(file).toContain('disabled');
  const about = renderToString(
    <ClaimInstructions challenge={{ ...base, method: 'about', fileUrl: null }} busy={false} onVerify={() => {}} />,
  );
  expect(about).toContain('第一個獨立段落');
  expect(about).toContain('請勿放在留言區');
});

const row = (patch: Partial<SiteRow>): SiteRow => ({ id: 1, home: 'https://example.test/', status: 'pending', ...patch });
test('a record offers only what it can still use', () => {
  // Claiming again would answer already_verified; an open claim shows its steps instead.
  expect(offersOf('claims', row({ status: 'verified' }), false)).toEqual(['recommend']);
  expect(offersOf('claims', row({}), true)).toEqual(['recommend']);
  // An expired claim must be able to start over.
  expect(offersOf('claims', row({}), false)).toEqual(['claim', 'recommend']);
  expect(offersOf('recommendations', row({ status: 'active' }), false)).toEqual(['claim', 'recommend']); // edits the reason
  expect(offersOf('requests', row({}), false)).toEqual(['claim', 'recommend']);
});
test('a claim keeps its steps only while its code is valid', () => {
  const claim = row({ method: 'file', token: 'wt', expiresAt: '2026-12-20T00:00:00Z' });
  const before = Date.parse('2026-12-19T00:00:00Z');
  expect(challengeOf(claim, before)).toMatchObject({
    marker: 'weblog-verification: wt',
    fileUrl: 'https://example.test/weblog-verification-wt.txt',
  });
  expect(challengeOf(claim, Date.parse('2026-12-21T00:00:00Z'))).toBeUndefined();
  expect(challengeOf({ ...claim, status: 'verified' }, before)).toBeUndefined();
  expect(siteState('claims', claim, true).label).toBe('待完成控制權驗證');
  expect(siteState('claims', claim, false).label).toBe('驗證申請已過期');
});
test('the static login page never renders the query-dependent notice on the server', () => {
  expect(renderToString(<LoginError />)).toBe('');
});

test('a failed check is announced inside the steps, named for its own site', () => {
  const challenge = {
    id: 7,
    home: 'https://second.test/',
    method: 'meta',
    token: 'wt',
    marker: 'm',
    fileUrl: null,
    expiresAt: '2027-01-01T00:00:00Z',
  };
  const html = renderToString(
    <ClaimInstructions challenge={challenge} busy={false} onVerify={() => {}} failure="還沒找到驗證碼。" />,
  ).replace(/<!-- -->/g, '');
  expect(html).toMatch(/aria-describedby="verify-failure-7"[^>]*>我已發布，驗證網站<\/button><p id="verify-failure-7" role="alert"/);
  expect(html).toContain('second.test：</span>還沒找到驗證碼。');
  const idle = renderToString(<ClaimInstructions challenge={challenge} busy={false} onVerify={() => {}} />);
  expect(idle).not.toContain('role="alert"');
  expect(idle).not.toContain('aria-describedby');
});
