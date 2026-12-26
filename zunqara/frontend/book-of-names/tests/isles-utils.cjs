const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.IS_BASE || 'http://127.0.0.1:18398';
const run = async fn => {
  const b = await chromium.launch({ channel: process.env.IS_BROWSER || 'msedge', args: ['--mute-audio'] });
  const errors = [];
  try {
    async function phone(session) {
      const p = await b.newPage({
        viewport: {
          ...(process.argv.includes('--compact') ? { width: 320, height: 568 } : { width: 390, height: 844 }),
        },
        hasTouch: true,
      });
      p.setDefaultTimeout(4800);
      p.on('pageerror', e => errors.push(e.message));
      p.on('response', r => {
        if (r.status() >= 500 || (r.status() >= 400 && r.url().includes('/art/isles/')))
          errors.push(r.status() + ' ' + r.url());
      });
      if (session)
        await p.addInitScript(s => {
          if (!sessionStorage.getItem('zungara.book.session'))
            sessionStorage.setItem('zungara.book.session', JSON.stringify(s));
        }, session);
      await p.goto(base);
      const hit = async t => p.getByText(t, { exact: true }).first().click();
      const btn = async name => p.getByRole('button', { name, exact: true }).first().click();
      const see = async t => p.getByText(t, { exact: true }).first().waitFor();
      const shot = async n => {
        await p.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map(img => img.decode().catch(() => {})));
          await Promise.all([...document.querySelectorAll('.is-stage')].map(async el => {
            const url = getComputedStyle(el).backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
            if (!url) return;
            const img = new Image();
            img.src = url;
            await img.decode();
          }));
        });
        await p.waitForTimeout(150);
        if (process.env.IS_SHOTS) await p.screenshot({ path: process.env.IS_SHOTS + '/' + n + '.png' });
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'horizontal overflow ' + n
        );
      };
      const sessionData = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('zungara.book.session')));
      return { p, hit, btn, see, shot, sessionData };
    }
    await fn({
      phone,
      assert,
      api,
      guest: mode => api(null, '/sessions/guest', { mode, deviceId: crypto.randomUUID() }),
    });
    assert.deepEqual(errors, []);
    console.log('OK', process.argv[1]);
  } catch (e) {
    console.error(errors, e);
    for (const c of b.contexts())
      for (const p of c.pages()) console.error((await p.locator('body').innerText()).slice(-400));
    process.exitCode = 1;
  } finally {
    await b.close();
  }
};
async function api(s, path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(base + '/api/v1' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
      ...(s ? { Authorization: 'Bearer ' + s.accessToken, 'X-Zungara-App': 'book-of-names' } : {}),
    },
    body: body && JSON.stringify(body),
  });
  if (!r.ok) throw Error(path + ' ' + r.status() + ' ' + (await r.text()));
  return r.status === 204 || r.status === 202 ? null : r.json();
}
module.exports = { run };
