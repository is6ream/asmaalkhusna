const { playGift } = require('./gift-gestures.cjs');
const { assert, button, click, heading, label, text, login, addChild, chooseLibraryCourse, pairLibrary, get, screenshot, run } =
  require('./platform-helpers.cjs');

async function sendLesson(parent, withDue = false) {
  await click(parent, 'Дать задание');
  if (withDue) {
    await click(parent, 'К дате');
    const due = label(parent, 'Срок задания');
    await due.fill(await due.getAttribute('min'));
    await due.blur();
    await screenshot(parent, '03 Назначение со сроком.png');
  }
  await click(parent, 'Отправить задание');
  await text(parent, 'Письмо отправлено · Алия.');
}

run(async makePage => {
  const parent = await makePage();
  const child = await makePage();
  await parent.addInitScript(() => localStorage.setItem('zungara.platform.theme', 'library'));
  await child.addInitScript(() => localStorage.setItem('zungara.platform.theme', 'library'));
  await login(parent, 'parent');
  await addChild(parent, 'Алия');
  await addChild(parent, 'Юсуф');
  await chooseLibraryCourse(parent, 'Арабские буквы');
  await click(parent, 'Алия');
  await chooseLibraryCourse(parent, 'Имена Аллаха');
  await button(parent, /Курс при входе.*Имена Аллаха/).waitFor();
  await pairLibrary(parent, child);
  await heading(child, 'Моя полка');
  await text(child, 'Пройдено 0 из 9');
  await button(child, 'Начать урок').waitFor();
  await screenshot(child, '01 Полка до первого зачёта.png');
  await button(child, /В коллекции пока нет значков/).click();
  await text(child, 'Первый значок появится после урока «Ар-Рахман».');
  await click(child, 'Моя полка');

  await sendLesson(parent);
  await button(parent, /Ар-Рахман.*Назначено/).click();
  await parent.locator('.library-parent-task summary').click();
  await click(parent, 'Снять задание');
  await text(parent, 'Снято');
  await click(parent, 'К дневнику семьи');
  await sendLesson(parent, true);
  await text(parent, /Назначено · до/);

  await click(child, 'Письма');
  await heading(child, 'Мои письма');
  await text(child, 'Новое задание');
  await text(child, 'Задание снято');
  await screenshot(child, '02 Новое письмо.png');
  await click(child, 'Начать урок');
  await text(child, 'Урок скачан.');
  await child.waitForFunction(() => !!navigator.serviceWorker.controller);
  const started = (await get(child, '/me/learning-entry')).nextAction;
  assert.equal(started.kind, 'resume');

  await screenshot(child, '02 Карточка Ар-Рахмана.png');
  await click(child, 'Послушать имя и объяснение');
  await heading(child, 'Как звучит имя');
  await screenshot(child, 'Произношение Ар-Рахмана.png');
  await click(child, 'Звук включён');
  assert.equal(await button(child, 'Послушать медленно').count(), 0);
  await click(child, 'Звук выключен');
  await button(child, 'Послушать медленно').waitFor();
  await click(child, 'К уроку');
  await click(child, 'Открыть историю «После дождя»');
  await click(child, 'Играть в «Найди пять благ»');
  for (const gift of ['Капля', 'Яблоко', 'Девочка', 'Мягкая щётка']) {
    await playGift(child, gift);
    await click(child, 'Следующая находка');
  }

  await button(parent, /Курс при входе/).click();
  const courses = parent.getByRole('group', { name: 'Курс при входе ребёнка' });
  await courses.getByRole('button', { name: /Арабские буквы/ }).click();
  await text(parent, /сохранится прогресс: 4 из 5 найденных благ/);
  await screenshot(parent, '02 Смена курса.png');
  await click(parent, 'Выбрать курс');
  await text(parent, 'Открывается при входе');
  await courses.getByRole('button', { name: /Имена Аллаха/ }).click();
  await click(parent, 'Выбрать курс');
  await text(parent, 'Открывается при входе');
  await click(parent, 'К дневнику семьи');

  await child.context().setOffline(true);
  const reload = await child.reload({ waitUntil: 'domcontentloaded' });
  assert.ok(reload.fromServiceWorker());
  await heading(child, 'Мой урок');
  await text(child, 'Найдено 4 из 5');
  await screenshot(child, '03 Продолжить офлайн.png');
  await click(child, 'На карту имён');
  await heading(child, 'Моя полка');
  await click(child, 'Продолжить урок');
  await click(child, 'Продолжить игру');
  await child.locator('.play-board').getByRole('button', { name: 'Одеяло', exact: true }).waitFor();

  await child.context().setOffline(false);
  await click(child, 'Назад');
  await click(child, 'Письма');
  await text(child, 'В процессе');
  await screenshot(child, '06 Письмо в процессе.png');
  await click(child, 'Продолжить задание');
  await child.locator('.play-board').getByRole('button', { name: 'Одеяло', exact: true }).waitFor();
  assert.equal((await get(child, '/me/learning-entry')).assignments[0].resumeAttemptId, started.attemptId);
  await child.context().setOffline(true);
  await child.waitForFunction(() => !navigator.onLine);
  await playGift(child, 'Одеяло');
  await click(child, 'Посмотреть все находки');
  await click(child, 'Играть в «Спасибо, Ар-Рахман!»');
  await click(child, 'Солнце');
  await click(child, 'Сохранить ответ');
  await click(child, 'Далее');
  await heading(child, 'Урок пройден');
  await text(child, 'Ответы сохранены на устройстве.');
  await child.context().setOffline(false);
  await heading(child, 'Первая награда');
  await text(child, 'Задание выполнено. Родитель увидит результат в отчёте.');

  await click(child, 'Открыть коллекцию');
  await text(child, 'Первый росток');
  await click(child, 'Моя полка');
  await text(child, 'Пройдено 1 из 9');
  await button(child, 'Повторить урок').waitFor();
  await screenshot(child, '04 Полка после зачёта.png');
  await child.setViewportSize({ width: 320, height: 640 });
  await click(child, 'Письма');
  await text(child, 'Выполнено');
  await text(child, 'Задание снято');
  await text(child, 'Новых писем пока нет. Здесь появятся задания от семьи.');
  assert.equal(await button(child, 'Продолжить задание').count(), 0);
  assert.ok(await child.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await screenshot(child, '05 История писем.png');

  await button(parent, /Задания и история/).click();
  await click(parent, 'Выполненные');
  await text(parent, 'Выполнено');
  assert.equal(await parent.getByText('Снято', { exact: true }).count(), 0);
  await parent.locator('.library-parent-task summary').click();
  await click(parent, 'Посмотреть результат');
  await text(parent, 'Выбор благодарности — Солнце');
  assert.equal(await parent.locator('.report-item li').count(), 6);

  await click(parent, 'Юсуф');
  await text(parent, 'За эту неделю занятий пока нет.');
  assert.equal(await parent.locator('.report-item').count(), 0);
  await click(parent, 'К дневнику семьи');
  await button(parent, /Курс при входе.*Арабские буквы/).waitFor();
  await click(parent, 'Алия');
  await click(parent, 'Дать задание');
  await label(parent, 'Тип задания').selectOption('home');
  await click(parent, 'Отправить задание');
  await button(parent, /Ар-Рахман.*Назначено/).waitFor();
  await button(parent, /Ар-Рахман.*Выполнено/).waitFor();
  await screenshot(parent, '01 Дневник семьи.png');
  await click(parent, 'Профиль ребёнка');
  await heading(parent, 'Профиль ребёнка');
  await click(parent, 'К дневнику семьи');
  await click(parent, 'Все задания');
  await heading(parent, 'Задания ребёнка');
  await click(parent, 'К дневнику семьи');
  await click(parent, 'Отчёт за неделю');
  await heading(parent, 'Отчёт за неделю');
  await click(parent, 'К дневнику семьи');
  await button(parent, /Ар-Рахман.*Назначено/).click();
  await screenshot(parent, '04 Задания ребёнка.png');
  await parent.locator('.library-parent-task').filter({ hasText: 'Практика дома' }).locator('summary').click();
  await click(parent, 'Подтвердить практику');
  await click(parent, 'К дневнику семьи');
  await button(parent, /Ар-Рахман.*Выполнено/).click();
  await parent.locator('.report-item[data-category=home]').waitFor();
  for (const summary of await parent.locator('.report-item[open] summary').all()) await summary.click();
  const colors = await parent.locator('.stats .panel').evaluateAll(cards => cards.map(card => [
    getComputedStyle(card).color,
    getComputedStyle(card.querySelector('strong')).color,
    getComputedStyle(card.querySelector('span')).color,
  ]));
  assert.equal(colors.length, 3);
  assert.ok(colors.every(([ink, count, label]) => ink === count && ink === label));
  await screenshot(parent, '07 Семейный отчёт.png');
  await label(parent, 'Вид занятия').selectOption('home');
  assert.equal(await parent.locator('.report-item[data-category=lesson]').count(), 0);
  await label(parent, 'Курс').selectOption({ label: 'Арабские буквы' });
  await text(parent, 'По выбранным условиям занятий нет.');
  assert.equal(await parent.locator('.report-item').count(), 0);
  await parent.setViewportSize({ width: 320, height: 640 });
  assert.equal(await parent.evaluate(() => document.documentElement.scrollWidth), 320);
  const dock = parent.getByRole('navigation', { name: 'Разделы платформы' });
  const position = await dock.boundingBox();
  assert.ok(position.y + position.height <= 640);
  await parent.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  assert.deepEqual(await dock.boundingBox(), position);
  await dock.getByRole('button', { name: 'Курсы', exact: true }).click();
  await heading(parent, 'Каталог курсов');
  await click(parent, 'Семья');
  await heading(parent, 'Дневник семьи');
  await parent.setViewportSize({ width: 390, height: 844 });
  await click(parent, 'Мой профиль');
  await label(parent, 'Имя или псевдоним').fill('Мария');
  await click(parent, 'Далее');
  await heading(parent, 'Мой профиль');
  await click(parent, 'Настройки занятий');
  const selectChild = label(parent, 'Ребёнок');
  await selectChild.selectOption({ label: 'Алия' });
  const illustrationSwitch = (checked) => parent.getByRole('switch', { name: 'Показывать людей и животных', checked });
  await illustrationSwitch(true).click();
  await illustrationSwitch(false).waitFor();
  await screenshot(parent, '46 Настройки занятий и иллюстраций.png');
  await selectChild.selectOption({ label: 'Юсуф' });
  await illustrationSwitch(true).waitFor();
  await selectChild.selectOption({ label: 'Алия' });
  await illustrationSwitch(false).waitFor();

  await child.reload({ waitUntil: 'domcontentloaded' });
  await heading(child, 'Моя полка');
  await click(child, 'Настройки');
  await text(child, 'Семья отключила эти изображения для твоего профиля.');
  const childSwitch = child.getByRole('checkbox', { name: 'Показывать людей и животных' });
  assert.equal(await childSwitch.isDisabled(), true);
  assert.equal(await childSwitch.isChecked(), false);
  await click(child, 'Вернуться');
  await click(child, 'Повторить урок');
  await text(child, 'Урок скачан.');
  await click(child, /^Открыть историю/);
  await click(child, 'Играть в «Найди пять благ»');
  for (const gift of ['Капля', 'Яблоко']) {
    await playGift(child, gift);
    await click(child, 'Следующая находка');
  }
  await child.locator('.play-board').getByRole('button', { name: 'Плед', exact: true }).waitFor();
  await child.context().setOffline(true);
  await child.reload({ waitUntil: 'domcontentloaded' });
  await heading(child, 'Мой урок');
  await text(child, 'Найдено 2 из 5');
  await click(child, 'Продолжить игру');
  await child.locator('.play-board').getByRole('button', { name: 'Плед', exact: true }).waitFor();
  await heading(child, 'Тёплый плед');
  await screenshot(child, 'Игра без изображений людей.png');
  await illustrationSwitch(false).click();
  await illustrationSwitch(true).waitFor();
  await child.context().setOffline(false);
  await child.locator('.play-board').getByRole('button', { name: 'Девочка', exact: true }).waitFor();
  console.log('Passed: Library child shelf, family letter, offline lesson, parent report and per-child illustrations after reconnect.');
});
