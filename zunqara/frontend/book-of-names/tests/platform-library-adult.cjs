const path = require('node:path');
const { assert, button, click, heading, label, login, get, text, run } = require('./platform-helpers.cjs');

const name = '/me/adult/names/ar-rahman';
const part = (page, title) => page.locator('.azure-part').getByText(title, { exact: true }).click();
const menu = (page, title) => page.getByRole('navigation', { name: 'Разделы платформы' })
  .getByRole('button', { name: title, exact: true });
const snap = async (page, file) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(process.env.BOOK_TEST_OUTPUT, file) });
};
async function setup(page, displayName) {
  await label(page, 'Имя или псевдоним').fill(displayName);
  await click(page, 'Далее');
}
async function openRahman(page) {
  await page.locator('.azure-name-row').filter({ hasText: 'Ар-Рахман' }).click();
  await heading(page, 'Ар-Рахман');
  await heading(page, 'Разделы имени');
}

run(async makePage => {
  const page = await makePage();
  const audioPage = await makePage();
  for (const browserPage of [page, audioPage]) {
    await browserPage.addInitScript(() => localStorage.setItem('zungara.platform.theme', 'library'));
  }
  await login(page, 'platform');
  await heading(page, 'Библиотека');
  await menu(page, 'Курсы').click();
  await button(page, /Имена Аллаха/).click();
  await click(page, 'Открыть взрослый курс');
  await setup(page, 'Мария');
  await heading(page, 'Карта имён');
  assert.equal(await page.locator('.azure-name-row').count(), 99);
  await openRahman(page);
  assert.ok(await button(page, 'Далее').isDisabled());
  await snap(page, '07 Карточка имени.png');

  await part(page, 'Урок');
  await heading(page, 'Смысл имени');
  await text(page, 'Тема 1 из 3');
  await click(page, 'Следующая тема');
  await text(page, 'Тема 2 из 3');
  await click(page, 'Следующая тема');
  await text(page, 'Тема 3 из 3');
  await heading(page, 'Разница с Ар-Рахим');
  await page.locator('main[aria-busy=false]').waitFor();
  const topicPosition = (await get(page, name)).readingPosition;
  assert.equal(topicPosition.sectionId, 'lesson');
  assert.ok(topicPosition.paragraphIndex > 0);
  await click(page, 'В цитатник');
  await button(page, 'В цитатнике').waitFor();
  await snap(page, '08 Чтение и сохранение.png');

  await menu(page, 'Сервисы').click();
  await click(page, 'Цитатник');
  await heading(page, 'Мой цитатник');
  await text(page, 'Сохранён 1 отрывок');
  const [stored] = await get(page, '/me/adult/quotes');
  assert.equal(await page.locator('.azure-quote blockquote').textContent(), stored.text);
  await snap(page, '09 Личный цитатник.png');
  await click(page, 'Источник отрывка');
  await heading(page, 'Источник отрывка');
  await text(page, 'Атрибуция на редакционной сверке.');
  await snap(page, '58 Источник отрывка.png');
  await click(page, 'Открыть абзац в уроке');
  await page.locator('.azure-highlight').waitFor();
  assert.equal(await page.locator('.azure-highlight blockquote').textContent(), stored.text);
  assert.ok(await page.locator('.azure-highlight').evaluate(node => document.activeElement === node));
  await click(page, 'К цитатнику');
  await click(page, 'К моим занятиям');
  await click(page, 'Продолжить чтение');
  await text(page, 'Тема 3 из 3');
  await click(page, 'Отметить раздел прочитанным');

  await part(page, 'Корень');
  await heading(page, 'Корень имени');
  await snap(page, '10 Корень имени.png');
  await click(page, 'Отметить раздел прочитанным');
  await text(page, '2/3');
  await snap(page, '57 Урок в процессе.png');
  await click(page, 'Продолжить чтение');
  await heading(page, 'Практика');
  await click(page, 'Отметить действие в жизни');
  await button(page, 'Действие отмечено').waitFor();
  await snap(page, '11 Практика.png');
  await click(page, 'Отметить раздел прочитанным');
  await text(page, '3/3');
  await click(page, 'Далее');
  await heading(page, 'Имя изучено');
  assert.equal((await get(page, name)).completion.method, 'reading');
  await snap(page, '13 Имя изучено.png');

  await click(page, /^Запланировать повторение/);
  await heading(page, 'День повторения');
  const plan = button(page, /Запланировать на /);
  await plan.waitFor();
  const planBounds = await plan.boundingBox();
  const navigationBounds = await menu(page, 'Сервисы').boundingBox();
  assert.ok(planBounds.y + planBounds.height < navigationBounds.y);
  await snap(page, '14 День повторения.png');
  await click(page, /Запланировать на /);
  await click(page, 'Начать повторение');
  await heading(page, 'Самопроверка');
  assert.ok(await button(page, 'Проверить ответ').isDisabled());
  await click(page, 'Могущественный');
  await click(page, 'Проверить ответ');
  await text(page, 'Попробуйте снова. Вспомните значение имени.');
  await click(page, 'Милостивый');
  await click(page, 'Проверить ответ');
  await text(page, /^Верно\./);
  await snap(page, '15 Самопроверка.png');
  await page.locator('.azure-dock').getByRole('button', { name: 'К календарю', exact: true }).click();
  await text(page, 'Повторено');
  await click(page, 'Личный профиль');
  await button(page, /История.*Пройденные/).click();
  await heading(page, 'Мой прогресс');
  await text(page, 'Самопроверка · была ошибка');
  await text(page, 'Самопроверка · верный ответ');
  assert.equal((await get(page, '/me/adult/names')).completedRepeatCount, 1);
  await snap(page, '18 Мой прогресс.png');
  await page.setViewportSize({ width: 320, height: 640 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  const dock = await menu(page, 'Сервисы').boundingBox();
  assert.ok(dock.y + dock.height <= 640);

  await login(audioPage, 'adult', true);
  await setup(audioPage, 'Амина');
  await openRahman(audioPage);
  await part(audioPage, 'Аудиоурок');
  const clip = audioPage.locator('.azure-player audio');
  await audioPage.waitForFunction(() => document.querySelector('.azure-player audio')?.readyState >= 1);
  await snap(audioPage, '12 Полный аудиоурок.png');
  await clip.evaluate(audio => { audio.currentTime = audio.duration - 1; });
  await click(audioPage, 'К карточке имени');
  assert.ok(await button(audioPage, 'Далее').isDisabled());
  assert.equal((await get(audioPage, name)).audioProgress.coveredMs, 0);
  await part(audioPage, 'Аудиоурок');
  await audioPage.waitForFunction(() => document.querySelector('.azure-player audio')?.readyState >= 1);
  await clip.evaluate(async audio => { audio.currentTime = 0; audio.playbackRate = 15; await audio.play(); });
  await text(audioPage, 'Аудиоурок прослушан');
  await click(audioPage, 'К карточке имени');
  await text(audioPage, '0/3');
  await click(audioPage, 'Далее');
  await heading(audioPage, 'Имя изучено');
  assert.equal((await get(audioPage, name)).completion.method, 'audio');
  assert.equal((await get(audioPage, name)).readCount, 0);
  assert.deepEqual(await get(audioPage, '/me/adult/quotes'), []);
  console.log('Passed: Library adult reading, exact quote anchors, separate audio credit, calendar, review and completion history.');
});
