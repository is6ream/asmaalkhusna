const path = require('node:path');
const { assert, button, click, heading, label, text, login, addChild, chooseLibraryCourse, pairLibrary, get, run } =
  require('./platform-helpers.cjs');

const name = '/me/adult/names/ar-rahman';
const snap = async (page, file) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(process.env.BOOK_TEST_OUTPUT, file) });
};
const menu = (page, title) => page.getByRole('navigation', { name: 'Разделы платформы' }).getByRole('button', { name: title, exact: true });

run(async makePage => {
  const parent = await makePage();
  const child = await makePage();
  for (const page of [parent, child]) await page.addInitScript(() => localStorage.setItem('zungara.platform.theme', 'library'));
  await login(parent, 'platform');
  await menu(parent, 'Сервисы').click();
  await heading(parent, 'Сервисы');
  assert.equal(await parent.locator('.library-service-tile').count(), 4);
  await snap(parent, '42 Сервисы платформы.png');
  await click(parent, 'Аудиотека');
  await label(parent, 'Имя или псевдоним').fill('Мария');
  await click(parent, 'Далее');
  await heading(parent, 'Аудиотека');
  const recordings = parent.locator('.library-audio-row');
  assert.equal(await recordings.count(), 3);
  assert.deepEqual(await recordings.locator('time').allTextContents(), ['0:21', '3:19', '0:14']);

  await click(parent, 'Значение');
  assert.equal(await recordings.count(), 1);
  await recordings.getByText('Что значит Ар-Рахман').click();
  const preview = parent.getByRole('dialog', { name: 'Что значит Ар-Рахман' });
  await preview.waitFor();
  await parent.waitForFunction(() => document.querySelector('dialog audio')?.readyState >= 1);
  await click(parent, 'Закрыть запись');
  await preview.waitFor({ state: 'hidden' });
  assert.equal((await get(parent, name)).audioProgress?.coveredMs || 0, 0);
  await click(parent, 'Истории');
  assert.equal(await recordings.count(), 1);
  await recordings.getByText('После дождя').click();
  await parent.getByRole('dialog', { name: 'После дождя' }).waitFor();
  await click(parent, 'Закрыть запись');

  await click(parent, 'Слушать урок');
  await heading(parent, 'Аудиоурок');
  const adultAudio = parent.locator('.azure-player audio');
  await parent.waitForFunction(() => document.querySelector('.azure-player audio')?.readyState >= 1);
  const progressSaved = parent.waitForResponse(async response => response.ok() &&
    response.request().method() === 'PUT' && response.url().endsWith('/audio-progress') && (await response.json()).positionMs >= 3000);
  await adultAudio.evaluate(async audio => { audio.playbackRate = 8; await audio.play(); });
  await parent.waitForFunction(() => document.querySelector('.azure-player audio')?.currentTime > 3);
  await adultAudio.evaluate(audio => audio.pause());
  await parent.locator('.azure-dock').getByRole('button', { name: 'К аудиотеке', exact: true }).click();
  await button(parent, 'Продолжить').waitFor();
  await progressSaved;
  const position = (await get(parent, name)).audioProgress.positionMs;
  assert.ok(position >= 3000);
  await snap(parent, '43 Аудиотека.png');
  await click(parent, 'Продолжить');
  await parent.waitForFunction(ms => Math.abs(document.querySelector('.azure-player audio')?.currentTime * 1000 - ms) < 400, position);
  await parent.locator('.azure-dock').getByRole('button', { name: 'К аудиотеке', exact: true }).click();
  await click(parent, 'К сервисам');
  await heading(parent, 'Сервисы');

  await menu(parent, 'Семья').click();
  await addChild(parent, 'Юсуф');
  await addChild(parent, 'Алия');
  await chooseLibraryCourse(parent, 'Имена Аллаха');
  await click(parent, 'Дать задание');
  await label(parent, 'Тип задания').selectOption('audio');
  await click(parent, 'Отправить задание');
  await text(parent, 'Письмо отправлено · Алия.');
  await pairLibrary(parent, child);
  await click(child, 'Письма');
  await heading(child, 'После дождя');
  await click(child, 'Слушать историю');
  await heading(child, 'Послушай историю');
  const childAudio = child.locator('.library-story-task audio');
  await child.waitForFunction(() => document.querySelector('.library-story-task audio')?.readyState >= 1);
  await snap(child, '44 Аудиозадание ребёнку.png');

  await click(child, 'Слушать историю');
  await child.waitForFunction(() => document.querySelector('.library-story-task audio')?.currentTime > 1);
  await click(child, 'К письмам');
  await click(child, 'Продолжить прослушивание');
  const active = (await get(child, '/me/services')).find(item => item.kind === 'audio');
  assert.ok(active.playback.positionMs >= 1000 && !active.playback.complete);
  await child.waitForFunction(ms => Math.abs(document.querySelector('.library-story-task audio')?.currentTime * 1000 - ms) < 400,
    active.playback.positionMs);
  await childAudio.evaluate(audio => { audio.currentTime = audio.duration - .2; });
  await click(child, 'К письмам');
  assert.equal((await get(child, '/me/services')).find(item => item.id === active.id).playback.complete, false);
  await click(child, 'Продолжить прослушивание');
  await child.waitForFunction(() => document.querySelector('.library-story-task audio')?.readyState >= 1);
  await childAudio.evaluate(async audio => { audio.currentTime = 0; audio.playbackRate = 4; await audio.play(); });
  await text(child, 'Запись прослушана');
  await click(child, 'Завершить прослушивание');
  await text(child, 'Аудиоистория · результат сохранён.');
  await text(child, 'Выполнено');

  const [family] = await get(parent, '/families');
  const children = await get(parent, '/families/' + family.id + '/children');
  const alia = children.find(item => item.displayName === 'Алия');
  const sibling = children.find(item => item.displayName === 'Юсуф');
  const report = await get(parent, '/children/' + alia.id + '/reports/week');
  assert.equal(report.newLessonCount, 0);
  assert.equal(report.serviceSessionCount, 1);
  assert.equal(report.items[0].serviceTitle, 'После дождя');
  assert.equal((await get(parent, '/children/' + sibling.id + '/reports/week')).items.length, 0);
  await parent.locator('.library-parent-block').filter({ has: parent.getByRole('heading', { name: 'Последнее занятие' }) })
    .getByRole('button').click();
  await parent.locator('.report-item[data-category=service]').getByText('После дождя').waitFor();
  await snap(parent, 'Отчёт по аудиоистории.png');
  await click(parent, 'Уведомления');
  await heading(parent, 'Уведомления');
  await parent.locator('.library-inbox .report-link[data-unread]').waitFor();
  await snap(parent, '40 Уведомления семьи.png');
  await click(parent, 'Непрочитанные');
  await parent.locator('.library-inbox .report-link').filter({ hasText: 'Алия' }).first().click();
  await parent.locator('.report-item[data-category=service][open]').getByText('После дождя').waitFor();

  await child.setViewportSize({ width: 320, height: 640 });
  assert.equal(await child.evaluate(() => document.documentElement.scrollWidth), 320);
  assert.ok(await child.getByRole('navigation', { name: 'Детские разделы' }).isVisible());
  console.log('Passed: filters and real audio previews, server resume for adults, child pause and resume, seek is not credit, family audio report and sibling isolation.');
});
