// Click through the flows whose code changed, against fixture-gateway.mjs, at phone and desktop width.
//   CHROME=<binary> node docs/design-review/tools/fixture-flows.mjs http://127.0.0.1:WEB http://127.0.0.1:GATEWAY
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

// Optional third argument: a pattern choosing the flows to run.
const [base, gateway, only = '.'] = process.argv.slice(2);
const as = (session, data = 'normal') => fetch(`${gateway}/__state?data=${data}&session=${session}`);
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--renderer-process-limit=1'] });
let failed = 0;
async function flow(name, session, path, run) {
  if (!new RegExp(only).test(name)) return;
  for (const [size, options] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['mobile', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const context = await browser.newContext({ ...options, locale: 'zh-TW', timezoneId: 'Asia/Taipei', serviceWorkers: 'block' });
    await context.route((url) => url.origin !== new URL(base).origin, (route) => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
    try {
      await as(session);
      await page.goto(base + path, { waitUntil: 'load' });
      await run(page, size);
      assert.deepEqual(errors, []);
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, 'page scrolls sideways');
      console.log('ok  ', name, size);
    } catch (error) {
      failed++;
      console.log('FAIL', name, size, String(error.message).split('\n').slice(0, 3).join(' '));
    } finally {
      await context.close();
    }
  }
}
const button = (scope, name) => scope.getByRole('button', { name, exact: true });

await flow('my sites: recommend beside an open claim, then back to its steps', 'in', '/my/sites/', async (page) => {
  const card = page.locator('article', { hasText: 'second-draft.example' });
  await button(card, '我已發布，驗證網站').waitFor();
  assert.equal(await button(card, '這是我撰寫或管理的網站').count(), 0);
  await button(card, '我想具名推薦這個網站').click();
  await card.getByText('推薦理由').waitFor();
  assert.ok(await button(card, '確認推薦並排入檢查').isDisabled());
  await card.getByRole('checkbox').check();
  assert.ok(await button(card, '確認推薦並排入檢查').isEnabled());
  await button(card, '取消').click();
  await button(card, '我已發布，驗證網站').waitFor();
});
await flow('my sites: 撤回 asks first and can be cancelled', 'in', '/my/sites/', async (page) => {
  const card = page.locator('article', { hasText: 'my-notebook.example' });
  await button(card, '撤回認領').click();
  await button(card, '確認撤回認領').waitFor();
  assert.ok(await button(card, '確認撤回認領').evaluate((e) => e === document.activeElement), 'focus follows the question');
  await button(card, '取消').click();
  await button(card, '撤回認領').waitFor();
  assert.ok(await button(card, '撤回認領').evaluate((e) => e === document.activeElement), 'focus returns');
  assert.equal(await button(card, '確認撤回認領').count(), 0);
});
await flow('my sites: a recommendation keeps its reason and can change it', 'in', '/my/sites/', async (page) => {
  const card = page.locator('article', { hasText: '已具名推薦' });
  await button(card, '修改推薦理由').click();
  assert.match(await card.getByRole('textbox').inputValue(), /長期閱讀/);
  await card.getByRole('checkbox').check();
  assert.ok(await button(card, '更新推薦理由').isEnabled());
  await card.getByRole('textbox').fill('');
  assert.ok(await button(card, '更新推薦理由').isDisabled());
});
await flow('admin: a failed reload takes the action bar with the list', 'admin', '/admin/', async (page) => {
  await page.getByRole('checkbox').nth(1).check();
  const bar = page.getByRole('region', { name: '處理勾選的候選' });
  await bar.waitFor();
  await as('admin', 'error');
  await button(page, '已核准').click();
  await page.getByText('候選清單暫時無法載入').waitFor();
  await as('admin');
  await button(page, '待判定').click();
  await page.getByText('candidate-01.example').first().waitFor();
  assert.equal(await bar.count(), 0);
});
await flow('filters: the choice in force is in view, and an empty search names the filter', 'out', '/queue/?source=blogroll&q=slow', async (page) => {
  await page.getByText('這些篩選裡沒有「slow」').waitFor();
  const chip = page.getByRole('navigation', { name: '來源' }).locator('[aria-current]');
  const box = await chip.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width, 'current chip is off-screen');
  await page.getByRole('link', { name: '保留搜尋，取消篩選' }).click();
  await page.waitForURL((url) => !url.search.includes('source') && url.search.includes('q=slow'));
});
await flow('admin: tick, give a reason, approve; the result stays on the page', 'admin', '/admin/', async (page) => {
  await page.getByRole('checkbox').nth(1).check();
  const bar = page.getByRole('region', { name: '處理勾選的候選' });
  await bar.getByText('已勾選 1 筆').waitFor();
  assert.ok(await button(bar, '核准').isDisabled());
  await bar.getByRole('textbox').fill('示範原因');
  await button(bar, '核准').click();
  await page.getByText('已核准 1 筆；延後處理 1 筆').waitFor();
  await bar.waitFor({ state: 'detached' });
});
await flow('admin: evidence opens under its row; search without a match can be cleared', 'admin', '/admin/', async (page) => {
  await button(page, '查看').first().click();
  await page.getByText('發現路徑', { exact: true }).waitFor();
  await page.getByPlaceholder('搜尋名稱或網址').fill('zzqxv');
  await page.getByPlaceholder('搜尋名稱或網址').press('Enter');
  await page.getByText('沒有符合「zzqxv」的候選').waitFor();
  await button(page, '清除搜尋').click();
  await page.getByText('candidate-01.example').first().waitFor();
});
await flow('queue: filter, sort and search keep each other', 'out', '/queue/', async (page, size) => {
  await page.getByRole('link', { name: '未通過 25' }).click();
  await page.waitForURL(/state=failed/);
  if (size === 'mobile') await page.getByRole('navigation', { name: '排序' }).getByRole('link', { name: '網站' }).click();
  else await page.getByRole('columnheader', { name: '網站' }).getByRole('link').click();
  await page.waitForURL(/state=failed.*sort=site|sort=site.*state=failed/);
  await page.locator('#queue-query').fill('candidate-0');
  await page.locator('#queue-query').press('Enter');
  await page.waitForURL(/q=candidate-0/);
  assert.match(page.url(), /state=failed/);
});
await flow('login: a failed sign-in explains itself', 'out', '/login/?error=failed', async (page) => {
  await page.getByText('登入沒有完成').waitFor();
});
await flow('blog page: the rest of a long citation list opens in place', 'out', '/blogs/morning-notes.example/', async (page) => {
  await page.getByText(/顯示其餘 \d+ 個部落格/).first().click();
  await page.getByText('收起', { exact: true }).first().waitFor();
});
await flow('directory: tag and source filters combine', 'out', '/blogs/', async (page) => {
  await page.getByRole('navigation', { name: '標籤' }).getByRole('link', { name: /^技術/ }).click();
  await page.waitForURL(/genre=tech/);
  await page.locator('main summary', { hasText: '更多篩選' }).click();
  await page.getByRole('navigation', { name: '經營者' }).getByRole('link', { name: /^個人/ }).click();
  await page.waitForURL(/kind=personal/);
  assert.match(page.url(), /genre=tech/);
  await page.getByText('已套用 1').waitFor();
});
await flow('topic: long names stay on one line without widening the page', 'out', '/topics/AI/', async (page) => {
  await page.getByText('相關文章').waitFor();
});
await flow('home and citations: no card is wider than its list, so nothing is cut off', 'out', '/', async (page) => {
  for (const path of ['/', '/mentions/']) {
    await page.goto(base + path, { waitUntil: 'load' });
    await page.locator('[data-mention-card]').first().waitFor();
    const cut = await page.evaluate(() => [...document.querySelectorAll('[data-mention-card], [data-mention-card] li, [data-mention-card] p')].filter((e) => {
      const frame = e.closest('[data-mention-card]').parentElement.getBoundingClientRect();
      return e.getBoundingClientRect().right > frame.right + 1;
    }).length);
    assert.equal(cut, 0, `${path}: ${cut} parts reach past the card`);
  }
});
// Claim feedback. The gateway's own error codes are answered here; the fixture never performs a write.
const DRAFT = 'second-draft.example';
const answerVerify = (page, status, body) => page.route('**/api/me/sites/claims/*/verify', (route) => route.fulfill({ status, json: body }));
const inView = async (page, target) => {
  const box = await target.boundingBox();
  const header = (await page.locator('header').first().boundingBox())?.height ?? 0;
  return Boolean(box) && box.y >= header && box.y + box.height <= page.viewportSize().height;
};
for (const [code, status, text] of [
  ['verification_marker_not_found', 422, '還沒找到驗證碼'],
  ['verification_fetch_failed', 422, '目前無法讀取網站'],
  ['verification_cooldown', 429, '請至少等一分鐘'],
])
  await flow(`claim: ${code} shows right under the button, for this site only`, 'in', '/my/sites/', async (page) => {
    await answerVerify(page, status, { error: code });
    const card = page.locator('article', { hasText: DRAFT });
    const verify = button(card, '我已發布，驗證網站');
    // The worst place to press it: at the very bottom of the screen.
    await verify.evaluate((e) => scrollBy(0, e.getBoundingClientRect().bottom - innerHeight + 2));
    await verify.click();
    const alert = card.getByRole('alert');
    await alert.getByText(text).waitFor();
    assert.equal(await page.locator('main').getByRole('alert').count(), 1, 'one message on the page');
    assert.match(await alert.textContent(), new RegExp(`^${DRAFT}：`));
    const [a, b] = [await verify.boundingBox(), await alert.boundingBox()];
    assert.ok(a && b && b.y - (a.y + a.height) >= 0 && b.y - (a.y + a.height) <= 16, `gap ${b.y - (a.y + a.height)}px`);
    assert.ok(await inView(page, alert), 'message is on screen');
    assert.equal(await verify.getAttribute('aria-describedby'), await alert.getAttribute('id'));
    // Another action on the same card takes the old reason away.
    await button(card, '我想具名推薦這個網站').click();
    assert.equal(await card.getByRole('alert').count(), 0);
  });
await flow('claim: an expired request closes its steps and still says why', 'in', '/my/sites/', async (page) => {
  await answerVerify(page, 409, { error: 'claim_expired' });
  const card = page.locator('article', { hasText: DRAFT });
  await button(card, '我已發布，驗證網站').click();
  const alert = card.getByRole('alert');
  await alert.getByText('已過期或撤回').waitFor();
  assert.equal(await button(card, '我已發布，驗證網站').count(), 0);
  assert.ok(await inView(page, alert), 'message is on screen');
});
await flow('claim: a verified site says so', 'in', '/my/sites/', async (page) => {
  await answerVerify(page, 200, { verified: true, review: { status: 'pending' } });
  const card = page.locator('article', { hasText: DRAFT });
  await button(card, '我已發布，驗證網站').click();
  const status = card.getByText(/網站控制權已驗證。/);
  await status.waitFor();
  assert.ok(await inView(page, status), 'message is on screen');
  assert.equal(await card.getByRole('alert').count(), 0);
});
const clipboard = (page, write) => page.evaluate((mode) => {
  const writeText = mode === 'refuse' ? () => Promise.reject(new DOMException('denied', 'NotAllowedError')) : (text) => { window.copied = text; return Promise.resolve(); };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: mode === 'missing' ? undefined : { writeText } });
}, write);
for (const mode of ['refuse', 'missing'])
  await flow(`copy: ${mode === 'refuse' ? 'refused by the browser' : 'no clipboard'} says so and leaves the code selected`, 'in', '/my/sites/', async (page) => {
    await clipboard(page, mode);
    const card = page.locator('article', { hasText: DRAFT });
    await button(card, '複製驗證碼').click();
    const alert = card.getByRole('alert');
    await alert.getByText('無法自動複製').waitFor();
    assert.equal(await page.evaluate(() => String(getSelection()).replace(/\n/g, '')), await card.locator('pre').textContent());
    assert.equal(await button(card, '已複製').count(), 0);
    // Allowed the second time: the warning goes.
    await clipboard(page, 'allow');
    await button(card, '複製驗證碼').click();
    await button(card, '已複製').waitFor();
    assert.equal(await card.getByRole('alert').count(), 0);
  });
await flow('copy: the whole code reaches the clipboard and it is announced', 'in', '/my/sites/', async (page) => {
  await clipboard(page, 'allow');
  const card = page.locator('article', { hasText: DRAFT });
  await button(card, '複製驗證碼').click();
  await button(card, '已複製').waitFor();
  assert.equal(await page.evaluate(() => window.copied), await card.locator('pre').textContent());
  await card.getByRole('status').getByText('已複製驗證碼').waitFor({ state: 'attached' });
});
const sites = async () => (await as('in'), (await import('./fixture-data.mjs')).MY_SITES);
await flow('claim: withdrawn elsewhere, the reason stays on the card after the refresh', 'in', '/my/sites/', async (page) => {
  await answerVerify(page, 409, { error: 'claim_expired' });
  const all = await sites();
  const card = page.locator('article', { hasText: DRAFT });
  await button(card, '我已發布，驗證網站').waitFor();
  await page.route('**/api/me/sites', (route) => route.fulfill({ json: { ...all, claims: all.claims.map((c) => (c.id === 32 ? { ...c, status: 'revoked', token: undefined } : c)) } }));
  await button(card, '我已發布，驗證網站').click();
  await card.getByText('已撤回', { exact: true }).waitFor();
  const alert = card.getByRole('alert');
  await alert.getByText('已過期或撤回').waitFor();
  assert.ok(await inView(page, alert), 'message is on screen');
});
await flow('claim: started on a recommendation, its steps move to the claim list', 'in', '/my/sites/', async (page) => {
  const all = await sites();
  const home = 'https://neighbour-journal.example/';
  const claim = { id: 77, home, method: 'about', token: 'new-demo', expiresAt: '2027-12-24T10:20:00+08:00' };
  const card = page.locator('article', { hasText: '已具名推薦' });
  await button(card, '這是我撰寫或管理的網站').click();
  await card.getByRole('checkbox').check();
  await page.route('**/api/me/sites/claims', (route) => route.fulfill({ json: { ...claim, marker: 'weblog-verification: new-demo', fileUrl: null } }));
  const manual = Promise.withResolvers(), refresh = Promise.withResolvers();
  await page.route('**/api/me/sites', (route) => manual.resolve(route), { times: 1 });
  await button(page, '重新整理進度').click();
  const stale = await manual.promise;
  await page.route('**/api/me/sites', (route) => refresh.resolve(route));
  await button(card, '建立驗證申請').click();
  const route = await refresh.promise;
  await card.getByText('weblog-verification: new-demo').waitFor();
  assert.equal(await card.locator('button:enabled').filter({ hasText: '驗證網站' }).count(), 0);
  await route.fulfill({ json: { ...all, claims: [...all.claims, { ...claim, status: 'pending', relationship: 'both' }] } });
  await card.getByText('請到「我認領的網站」完成驗證步驟').waitFor();
  const response = page.waitForResponse((r) => r.request() === stale.request());
  await stale.fulfill({ json: all });
  await (await response).finished();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.equal(await page.getByText('weblog-verification: new-demo').count(), 1, 'one copy of the steps');
});
await flow('claim: a failed handover leaves usable steps on the original card', 'in', '/my/sites/', async (page) => {
  const card = page.locator('article', { hasText: '已具名推薦' });
  await button(card, '這是我撰寫或管理的網站').click();
  await card.getByRole('checkbox').check();
  await page.route('**/api/me/sites/claims', (route) => route.fulfill({ json: { id: 77, home: 'https://neighbour-journal.example/', method: 'about', token: 'new-demo', marker: 'weblog-verification: new-demo', expiresAt: '2027-12-24T10:20:00+08:00' } }));
  await as('in', 'error');
  await button(card, '建立驗證申請').click();
  await page.getByText('這次沒有更新成功').waitFor();
  await answerVerify(page, 422, { error: 'verification_marker_not_found' });
  await button(card, '我已發布，驗證網站').click();
  await card.getByRole('alert').getByText('還沒找到驗證碼').waitFor();
});
await flow('queue: a failed address check says so and can be asked again', 'out', '/queue/', async (page) => {
  let fail = true;
  await page.route('**/api/blog-suggestions**', (route) => (fail ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: { state: 'rejected', home: 'https://new-blog.example/' } })));
  await page.fill('#add-blog-url', 'new-blog.example');
  await button(page.locator('#add'), '檢查').click();
  await page.locator('#add').getByRole('alert').getByText('暫時無法檢查').waitFor();
  fail = false;
  await button(page.locator('#add'), '檢查').click();
  await page.locator('#add').getByText('先前已檢查過').waitFor();
  fail = true;
  await button(page.locator('#add'), '檢查').click();
  await button(page.locator('#add'), '再試一次').waitFor();
  fail = false;
  await button(page.locator('#add'), '再試一次').click();
  await page.locator('#add').getByText('先前已檢查過').waitFor();
});
await flow('admin: old rows cannot be acted on while the next answer loads', 'admin', '/admin/', async (page) => {
  await page.getByRole('checkbox').nth(1).check();
  const bar = page.getByRole('region', { name: '處理勾選的候選' });
  await bar.getByRole('textbox').fill('示範原因');
  assert.ok(await button(bar, '核准').isEnabled());
  await as('admin', 'loading');
  await page.getByPlaceholder('搜尋名稱或網址').fill('candidate');
  await page.getByPlaceholder('搜尋名稱或網址').press('Enter');
  await page.locator('table[aria-busy="true"]').waitFor();
  assert.ok(await button(bar, '核准').isDisabled());
  assert.ok(await page.getByRole('checkbox').nth(2).isDisabled());
});
await flow('admin: a stale filter response cannot unlock candidate actions', 'admin', '/admin/', async (page) => {
  await page.getByRole('checkbox').nth(1).check();
  const approved = Promise.withResolvers(), pending = Promise.withResolvers();
  await page.route('**/api/admin/discovery?**', (route) => (route.request().url().includes('status=approved') ? approved : pending).resolve(route));
  await button(page, '已核准').click();
  const old = await approved.promise;
  await button(page, '待判定').click();
  const current = await pending.promise;
  const response = page.waitForResponse((r) => r.url() === old.request().url());
  await old.fulfill({ json: { candidates: [], nextCursor: null } });
  await (await response).finished();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.ok(await page.locator('table[aria-busy="true"]').isVisible());
  assert.ok(await page.getByRole('checkbox').nth(1).isDisabled());
  await current.fulfill({ json: { candidates: [], nextCursor: null } });
  await page.getByText('沒有待判定的候選').waitFor();
});
await flow('phones: tapping a relative time shows the exact one', 'out', '/queue/', async (page, size) => {
  if (size !== 'mobile') return;
  await page.locator('[data-list="queue"] time').first().tap();
  await page.getByRole('status').getByText(/2026\/12\/20 \d\d:\d\d（台北時間）/).waitFor();
});
await flow('my sites: an empty page can still be refreshed', 'in', '/my/sites/', async (page) => {
  await page.route('**/api/me/sites', (route) => route.fulfill({ json: { claims: [], recommendations: [], requests: [] } }));
  await page.reload();
  await page.getByText('還沒有網站紀錄').waitFor();
  await page.unroute('**/api/me/sites');
  await as('in', 'error');
  await button(page, '重新整理進度').click();
  await page.getByRole('alert').filter({ hasText: '這次沒有更新成功' }).waitFor();
  await as('in');
  await button(page, '重新整理進度').click();
  await page.locator('article').first().waitFor();
  assert.equal(await page.locator('main').getByRole('alert').count(), 0);
});
await as('out');
await browser.close();
process.exit(failed ? 1 : 0);
