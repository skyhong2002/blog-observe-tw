// Click through the flows whose code changed, against fixture-gateway.mjs, at phone and desktop width.
//   CHROME=<binary> node docs/design-review/tools/fixture-flows.mjs http://127.0.0.1:WEB http://127.0.0.1:GATEWAY
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const [base, gateway] = process.argv.slice(2);
const as = (session, data = 'normal') => fetch(`${gateway}/__state?data=${data}&session=${session}`);
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--renderer-process-limit=1'] });
let failed = 0;
async function flow(name, session, path, run) {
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
await as('out');
await browser.close();
process.exit(failed ? 1 : 0);
