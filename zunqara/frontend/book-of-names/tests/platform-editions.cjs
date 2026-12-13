const { execFileSync } = require('node:child_process');
const { assert, button, click, get, heading, login, screenshot, run } = require('./platform-helpers.cjs');

const name = '/me/adult/names/ar-rahman';
const part = (page, label) => page.locator('.azure-part').filter({ hasText: label }).first().click();
async function openQuotes(page) {
  await page.getByRole('navigation', { name: 'Разделы платформы' }).getByRole('button', { name: 'Сервисы', exact: true }).click();
  await click(page, 'Цитатник');
  await heading(page, 'Мой цитатник');
}
async function openPassage(page) {
  await part(page, 'Урок');
  await click(page, 'Следующая тема');
  await click(page, 'Следующая тема');
}

async function openDownloadedLesson(page, displayName, alternate = false) {
  await page.addInitScript(() => localStorage.setItem('zungara.platform.theme', 'library'));
  await login(page, 'adult', alternate);
  await page.getByLabel('Имя или псевдоним').fill(displayName);
  await click(page, 'Далее');
  await page.locator('.azure-name-row').filter({ hasText: 'Ар-Рахман' }).first().click();
  await page.getByText('Доступно без интернета', { exact: true }).waitFor();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}

run(async makePage => {
  const page = await makePage();
  await openDownloadedLesson(page, 'Мария');
  const edition = await get(page, name);
  const [passage] = edition.passages;

  await openPassage(page);
  await click(page, 'В цитатник');
  await button(page, 'В цитатнике').waitFor();
  await click(page, 'Отметить раздел прочитанным');
  await page.waitForFunction(async () => {
    const { accessToken } = JSON.parse(sessionStorage.getItem('zungara.book.session'));
    const request = await fetch('/api/v1/me/adult/quotes', { headers: { Authorization: 'Bearer ' + accessToken } });
    return request.ok && (await request.json()).length === 1;
  });
  const context = page.context();
  await context.setOffline(true);
  await part(page, 'Корень');
  await click(page, 'Отметить раздел прочитанным');
  await page.locator('[role=progressbar][aria-label="Разделы имени"][aria-valuenow="2"]').waitFor();

  const deviceReader = await makePage();
  await openDownloadedLesson(deviceReader, 'Амина', true);
  await deviceReader.context().setOffline(true);
  await openPassage(deviceReader);
  await click(deviceReader, 'В цитатник');
  await button(deviceReader, 'В цитатнике').waitFor();
  assert.deepEqual(await get(deviceReader, '/me/adult/quotes'), []);

  const [command, ...args] = JSON.parse(process.env.ZUNGARA_EDITOR_COMMAND);
  const result = execFileSync(command, [...args, 'withdraw', '--name-code', 'ar-rahman',
    '--revision', edition.revisionId], { encoding: 'utf8', timeout: 60_000 });
  assert.equal(JSON.parse(result).status, 'withdrawn');

  await context.setOffline(false);
  await page.getByText('Редакция снята. Ответы, которые оставались на устройстве, не засчитаны.', { exact: true }).waitFor();
  assert.equal((await get(page, name, 410)).code, 'adult_edition_withdrawn');
  await openQuotes(page);
  await click(page, 'Открыть сохранённую копию');
  await heading(page, 'Редакция недоступна');
  assert.equal(await page.locator('.azure-edition-copy blockquote').textContent(), passage.text);
  await screenshot(page, 'Библиотека — редакция недоступна.png');
  await click(page, 'К карточке имени');
  await page.getByText('Редакция урока снята с публикации.', { exact: true }).waitFor();
  await click(page, 'К цитатнику');
  await click(page, 'Открыть сохранённую копию');
  await click(page, 'Вернуться в цитатник');
  const mediaUrls = [edition.audio.url, edition.pronunciation.url, edition.definitionAudio.url];
  await page.waitForFunction(async urls => (await Promise.all(urls.map(url => caches.match(url)))).every(item => !item), mediaUrls);

  await context.setOffline(true);
  assert.ok((await page.reload({ waitUntil: 'domcontentloaded' })).fromServiceWorker());
  await openQuotes(page);
  await click(page, 'Открыть сохранённую копию');
  await heading(page, 'Редакция недоступна');
  assert.equal(await page.locator('.azure-edition-copy blockquote').textContent(), passage.text);
  await click(page, 'Вернуться в цитатник');
  await click(page, 'Убрать из цитатника');
  await heading(page, 'Пока пусто');
  await context.setOffline(false);
  await page.waitForFunction(async () => {
    const { accessToken } = JSON.parse(sessionStorage.getItem('zungara.book.session'));
    const request = await fetch('/api/v1/me/adult/quotes', { headers: { Authorization: 'Bearer ' + accessToken } });
    return request.ok && (await request.json()).length === 0;
  });
  await deviceReader.context().setOffline(false);
  await deviceReader.getByText('Редакция снята. Ответы, которые оставались на устройстве, не засчитаны.', { exact: true }).waitFor();
  await openQuotes(deviceReader);
  await click(deviceReader, 'Открыть сохранённую копию');
  const deviceNote = deviceReader.getByText('Сохранено только на этом устройстве', { exact: true });
  await deviceNote.waitFor();
  assert.equal(await deviceNote.evaluate(element => getComputedStyle(element).color), 'rgb(89, 75, 96)');
  assert.equal(await deviceReader.locator('.azure-edition-copy blockquote').textContent(), passage.text);
  await screenshot(deviceReader, 'Библиотека — копия на устройстве.png');
  assert.deepEqual(await get(deviceReader, '/me/adult/quotes'), []);
  await click(deviceReader, 'Вернуться в цитатник');
  await click(deviceReader, 'Убрать из цитатника');
  await heading(deviceReader, 'Пока пусто');
  console.log('Passed: staff withdrawal, preserved server and device copies, blocked old lesson, offline reconnect and quote removal.');
});
