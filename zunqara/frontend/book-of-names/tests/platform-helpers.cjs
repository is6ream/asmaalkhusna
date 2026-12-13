const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.BOOK_TEST_URL;
const label = (page, name) => page.getByLabel(name, { exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const click = (page, name) => button(page, name).click();
const heading = (page, name) => page.getByRole('heading', { name, exact: true }).waitFor();
const text = (page, name) => page.getByText(name, { exact: true }).waitFor();

async function checkRaisedAction(page, target, face, edge) {
  await target.scrollIntoViewIfNeeded();
  const normal = await target.evaluate(element => ({
    top: parseFloat(getComputedStyle(element,'::after').top),
    face: getComputedStyle(element,'::after').backgroundColor,
    edge: getComputedStyle(element,'::before').backgroundColor,
  }));
  assert.equal(normal.face,face);
  assert.equal(normal.edge,edge);
  const box = await target.boundingBox();
  await page.mouse.move(box.x + box.width / 2,box.y + box.height / 2);
  await page.mouse.down();
  try {
    const handle = await target.elementHandle();
    await page.waitForFunction(({element,top}) =>
      parseFloat(getComputedStyle(element,'::after').top) === top,{element:handle,top:normal.top + 4});
    assert.deepEqual(await target.boundingBox(),box,'the touch target stays in place during the press');
  } finally {
    await page.mouse.move(0,0);
    await page.mouse.up();
  }
}

async function browserRun(task) {
  const browser = await chromium.launch({ channel: process.env.BOOK_BROWSER_CHANNEL, headless: true });
  const errors = [];
  const pages = [];
  async function page(mobile = true) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: mobile, hasTouch: mobile,
    });
    const page = await context.newPage();
    pages.push(page);
    page.setDefaultTimeout(20_000);
    page.on('pageerror', failure => errors.push(failure.message));
    page.on('response', response => {
      if (response.status() >= 400 && response.url().includes('/art/')) errors.push('Missing artwork: ' + response.url());
    });
    return page;
  }
  try {
    await task(page);
    assert.deepEqual(errors, []);
  } catch (error) {
    for (const [index, page] of pages.entries()) {
      if (page.isClosed()) continue;
      const headings = await page.getByRole('heading').allTextContents().catch(() => []);
      const alerts = await page.getByRole('alert').allTextContents().catch(() => []);
      console.error('Browser page', index + 1, { headings, alerts });
    }
    throw error;
  } finally { await browser.close(); }
}

async function login(page, mode, alternate = false, address = origin) {
  await page.goto(address + '?mode=' + mode + '&access=login');
  await label(page, 'Электронная почта').fill(process.env[alternate ? 'BOOK_TEST_SECOND_LOGIN' : 'BOOK_TEST_LOGIN']);
  await label(page, 'Пароль').fill(process.env[alternate ? 'BOOK_TEST_SECOND_PASSWORD' : 'BOOK_TEST_PASSWORD']);
  await click(page, 'Войти');
}
async function addChild(page, displayName) {
  await button(page, 'Создать детский профиль').or(button(page, 'Добавить ребёнка')).click();
  await label(page, 'Имя ребёнка').fill(displayName);
  await click(page, 'Сохранить профиль');
  await page.getByRole('button', { name: new RegExp(displayName), pressed: true }).waitFor();
}
async function pair(parent, child) {
  await click(parent, 'Получить код для ребёнка');
  const code = await label(parent, 'Одноразовый код').inputValue();
  await click(parent, 'Скрыть код');
  await child.goto(origin + '?mode=child&access=pair');
  await label(child, 'Код от родителя').fill(code);
  await click(child, 'Войти');
}
async function chooseLibraryCourse(parent, title) {
  await button(parent, /Курс при входе/).click();
  await heading(parent, 'Курс для ребёнка');
  await parent.getByRole('group', { name: 'Курс при входе ребёнка' }).getByRole('button', { name: new RegExp(title) }).click();
  await click(parent, 'Выбрать курс');
  await text(parent, 'Открывается при входе');
  await click(parent, 'К дневнику семьи');
}

async function pairLibrary(parent, child) {
  await click(parent, 'Профиль и устройства ребёнка');
  await pair(parent, child);
  await click(parent, 'К дневнику семьи');
}

async function get(page, route, status = 200) {
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem('zungara.book.session')).accessToken);
  const response = await page.context().request.get(origin + '/api/v1' + route, {
    headers: { Authorization: 'Bearer ' + token },
  });
  assert.equal(response.status(), status, route);
  return response.status() === 204 ? undefined : response.json();
}
async function screenshot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path: path.join(process.env.BOOK_TEST_OUTPUT, name), fullPage: true});
}
function run(task) {
  browserRun(task).catch(error => { console.error(error); process.exitCode = 1; });
}

module.exports = { assert, origin, button, click, heading, label, text, login, addChild, pair, chooseLibraryCourse, pairLibrary, get, screenshot, run, checkRaisedAction };
