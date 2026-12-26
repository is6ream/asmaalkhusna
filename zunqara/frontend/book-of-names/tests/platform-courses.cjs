const { assert, button, click, heading, label, text, login, addChild, chooseLibraryCourse, pairLibrary, get, screenshot, run } = require('./platform-helpers.cjs');

async function checkDock(page, selector) {
  const original = page.viewportSize();
  for (const [width, height] of [[320, 568], [375, 667], [414, 784], [390, 844]]) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(async selector => {
      await document.fonts.ready;
      const nav = document.querySelector('.library-platform-nav').getBoundingClientRect();
      const last = document.querySelector(selector).getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth - innerWidth, bottom: nav.bottom, obscured: last.bottom - nav.top };
    }, selector);
    assert.equal(layout.overflow, 0);
    assert.ok(layout.bottom <= height, 'The library navigation must stay on screen');
    assert.ok(layout.obscured <= 0, selector + ' should fit above the dock on ' + width + '×' + height);
  }
  await page.setViewportSize(original);
}

async function phase(page, failFirst = false) {
  await button(page, 'К заданиям урока').waitFor();
  const entry = await get(page, '/me/learning-entry');
  assert.equal(entry.nextAction.kind, 'resume');
  const packet = await get(page, '/me/attempts/' + entry.nextAction.attemptId + '/offline');
  await click(page, 'К заданиям урока');
  for (const [index, step] of packet.steps.entries()) {
    await page.getByRole('heading', { name: step.prompt }).waitFor();
    if (failFirst && index === 0) {
      const wrong = step.choices.findIndex(choice => choice.id !== step.correct);
      await page.locator('.letter-option').nth(wrong).click();
      await click(page,'Настройки');
      await click(page,'Готово');
      assert.equal(await page.locator('.letter-option').nth(wrong).getAttribute('aria-pressed'),'true');
      const answered = page.waitForResponse(async response => {
        if (!response.ok() || !/\/(actions|sync)$/.test(response.url())) return false;
        const body = await response.json();
        return body.outcome === 'retry' || body.outcomes?.includes('retry');
      });
      await click(page, 'Проверить');
      await answered;
      await click(page, 'Подсказка');
    }
    await page.locator('.letter-option').nth(step.choices.findIndex(choice => choice.id === step.correct)).click();
    await click(page, 'Проверить');
  }
  await heading(page, 'Задания выполнены');
  await click(page, 'Завершить урок');
  await heading(page, 'Получилось!');
}

run(async makePage => {
  const parent = await makePage();
  const campus = await makePage();
  const library = await makePage(false);
  for (const page of [parent, campus, library]) await page.addInitScript(() => {
    if (!localStorage.getItem('zungara.platform.theme')) localStorage.setItem('zungara.platform.theme', 'campus');
  });
  await login(parent, 'platform');
  await heading(parent, 'Кампус знаний');
  await screenshot(parent, 'Кампус — главная.png');
  await click(parent, 'Настройки платформы');
  await click(parent, 'Библиотека');
  await click(parent, 'Готово');
  await heading(parent, 'Библиотека');
  await button(parent, 'Выбрать урок').waitFor();
  await parent.locator('.library-shortcuts img').evaluateAll(async images => Promise.all(images.map(image => image.decode())));
  assert.equal(await parent.locator('.library-shortcuts img').count(), 2);
  assert.equal(await button(parent, 'Истории и поступки').count(), 0, 'Unreleased stories must not open the audio library');
  await checkDock(parent, '.library-shortcuts');
  await screenshot(parent, 'Библиотека — главная.png');
  await click(parent, 'Курсы');
  await heading(parent, 'Каталог курсов');
  await button(parent, 'Имена Аллаха').waitFor();
  await screenshot(parent, 'Библиотека — каталог.png');
  await click(parent, 'Взрослым');
  await button(parent, 'Имена Аллаха').waitFor();
  assert.equal(await button(parent, 'Арабские буквы').count(), 0);
  await click(parent, 'Все');
  const search = label(parent, 'Поиск по курсам');
  await search.fill('История');
  await heading(parent, 'Курсы не найдены');
  assert.equal(await button(parent, /Арабские буквы/).count(), 0);
  await screenshot(parent, 'Библиотека — без результатов.png');
  await click(parent, 'Показать все курсы');
  assert.equal(await search.inputValue(), '');
  await search.fill('  АР — РАХМАН ');
  await button(parent, /Имена Аллаха/).waitFor();
  assert.equal(await button(parent, /Арабские буквы/).count(), 0);
  await button(parent, /Имена Аллаха/).click();
  await heading(parent, 'Имена Аллаха');
  await button(parent, /Ар-Рахман.*Милостивый/).waitFor();
  assert.deepEqual(await parent.locator('.library-formats > span').allTextContents(), ['Чтение', 'Аудио', 'Практика']);
  await button(parent, 'Выбрать курс для ребёнка').waitFor();
  await checkDock(parent, '.library-assign');
  await screenshot(parent, 'Библиотека — курс имён.png');
  await click(parent, 'К каталогу');
  assert.equal(await search.inputValue(), '  АР — РАХМАН ');
  await click(parent, 'Очистить поиск');
  await search.fill('мир вокруг');
  await click(parent, 'Мир вокруг нас');
  await heading(parent, 'Что нужно растению?');
  await click(parent, 'Пока не знаю');
  await heading(parent, 'Сравни два ростка');
  await click(parent, 'У окна');
  await click(parent, 'Проверю землю позже');
  await heading(parent, 'Первое наблюдение');
  await click(parent, 'В каталог');
  await click(parent, 'Очистить поиск');
  await button(parent, /Арабские буквы/).click();
  await heading(parent, 'Арабские буквы');
  await parent.locator('.library-program-row').first().waitFor();
  await screenshot(parent, 'Библиотека — курс букв.png');
  await click(parent, 'Все 14 уроков');
  await parent.locator('.library-program-row').nth(13).waitFor();
  assert.equal(await parent.locator('.library-program-row').count(), 14);
  await click(parent, 'Назначить урок');
  for (const name of ['Юсуф','Алия']) await addChild(parent, name);

  await parent.getByRole('button', {name:/Юсуф/}).click();
  await click(parent,'Дать задание');
  await label(parent, 'Курс задания').selectOption({label:'Арабские буквы'});
  await label(parent, 'Курс задания').selectOption({label:'Имена Аллаха'});
  await label(parent, 'Тип задания').selectOption('audio');
  await click(parent,'К дате');
  const due = label(parent, 'Срок задания');
  await due.fill(await due.getAttribute('min'));
  await click(parent,'К дневнику семьи');
  await chooseLibraryCourse(parent, 'Арабские буквы');
  await click(parent,'Дать задание');
  assert.equal(await label(parent, 'Курс задания').locator('option:checked').textContent(), 'Арабские буквы');
  assert.equal(await label(parent, 'Тип задания').inputValue(), 'lesson');
  assert.equal(await label(parent, 'Урок').locator('option:checked').textContent(), 'Алиф и ба');
  assert.equal(await due.count(), 0);

  await click(parent, 'Отправить задание');
  await text(parent, 'Назначено');
  await pairLibrary(parent, campus);
  await heading(campus, 'Путь по буквам');
  assert.equal(await button(campus, 'Каталог курсов').count(),0);
  await campus.getByText('Все пары букв',{exact:true}).click();
  assert.ok(await button(campus, /02 · Та и са/).isDisabled());
  const nav = campus.getByRole('navigation',{name:'Детские разделы'});
  const dock = await nav.boundingBox();
  await campus.evaluate(() => window.scrollTo(0,document.documentElement.scrollHeight));
  assert.deepEqual(await nav.boundingBox(),dock);
  await click(campus, 'Письма');
  await heading(campus, 'Письма от семьи');
  await heading(campus, 'Алиф и ба');
  await screenshot(campus, 'Кампус — письмо с заданием.png');
  await click(campus, 'Начать урок');
  await phase(campus, true);
  await screenshot(campus, 'Кампус — награда.png');
  await click(campus, 'Посмотреть сад на карте');
  await heading(campus, 'Открытый сад');
  await campus.getByAltText('Открытые ворота сада').waitFor();
  await screenshot(campus, 'Кампус — открытый сад.png');
  await click(campus, 'Войти в сад');
  await heading(campus, 'Прогулка по саду');
  await click(campus, 'К следующему уроку');
  await heading(campus, 'Та и са');
  for (let index = 2; index <= 14; index += 1) {
    await phase(campus);
    if (index < 14) await click(campus, /Следующая пара · /);
  }
  await click(campus, 'На карту');
  await text(campus, 'Арабские буквы · 14 из 14 изучено');
  const course = await get(campus, '/me/learning-entry');
  assert.equal(course.progress.completedCount, 14);
  assert.equal(course.nextAction, null);
  await button(parent, /Открыть отчёт|Выполнено/).click();
  await click(parent, 'Обновить отчёт');
  await parent.locator('.report-item[data-category=lesson]').nth(13).waitFor();
  assert.equal(await parent.locator('.report-item[data-category=lesson]').count(), 14);
  const alifReport = parent.locator('.report-item[data-category=lesson]').filter({hasText:'Алиф и ба'});
  if (await alifReport.getAttribute('open') === null) await alifReport.locator('summary').click();
  await alifReport.getByText('Задание родителя',{exact:true}).waitFor();
  assert.ok(await alifReport.locator('li').count() > 0);

  await parent.getByRole('button',{name:/Алия/}).click();
  await text(parent,'За эту неделю занятий пока нет.');
  await click(parent,'К дневнику семьи');
  await chooseLibraryCourse(parent, 'Арабские буквы');
  await click(parent,'Дать задание');

  await click(parent,'Отправить задание');
  await pairLibrary(parent,library);
  await button(parent, /Открыть отчёт|Выполнено/).click();
  await heading(library,'Путь по буквам');
  await click(library,'Настройки');
  await click(library,'Библиотека');
  await click(library,'Готово');
  await heading(library,'Полка арабских букв');
  assert.equal(await library.getByAltText('Новая закладка на полке').count(),0);
  await click(library,/Начать задание · Алиф и ба/);
  assert.equal(await button(library,'Скачать урок для офлайна').count(),0);
  await text(library,'Урок скачан.');
  assert.equal(await library.locator('.library-folio').count(), 2);
  await screenshot(library, 'Библиотека — разворот букв.png');
  const entry = await get(library,'/me/learning-entry');
  const packet = await get(library,'/me/attempts/' + entry.nextAction.attemptId + '/offline');
  await library.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await library.context().setOffline(true);
  assert.ok((await library.reload({waitUntil:'domcontentloaded'})).fromServiceWorker());
  await click(library,/Продолжить · Алиф и ба/);
  await click(library,'К заданиям урока');
  const first = packet.steps[0];
  const wrong = first.choices.findIndex(item => item.id !== first.correct);
  await library.locator('.letter-option').nth(wrong).click();
  await click(library,'Проверить');
  await library.getByRole('status').filter({hasText:'Попробуй ещё раз'}).waitFor();
  await click(library,'Подсказка');
  for (const step of packet.steps) {
    await library.getByRole('heading',{name:step.prompt}).waitFor();
    await library.locator('.letter-option').nth(step.choices.findIndex(item => item.id === step.correct)).click();
    await click(library,'Проверить');
  }
  await click(library,'Завершить урок');
  await heading(library,'Урок пройден');
  await click(parent,'Обновить отчёт');
  await text(parent,'За эту неделю занятий пока нет.');
  await library.context().setOffline(false);
  await heading(library,'Получилось!');
  await library.locator('.library-bookmark').evaluate(image => image.decode());
  await screenshot(library, 'Библиотека — награда.png');
  await click(library,'Посмотреть на полке');
  await heading(library,'Моя полка');
  await library.getByAltText('Новая закладка на полке').waitFor();
  assert.equal(await library.locator('.letter-map').count(),1);
  await screenshot(library,'Библиотека — закладка на полке.png');
  await click(library,'Открыть страницу');
  await heading(library,'Страница на закладке');
  await click(parent,'Обновить отчёт');
  await parent.locator('.report-item').waitFor();
  assert.equal(await parent.locator('.report-item').count(),1);
  if (process.env.BOOK_TEST_BOOK_URL) {
    const book = await makePage();
    await login(book, 'parent', false, process.env.BOOK_TEST_BOOK_URL);
    await book.getByRole('button', { name: /Юсуф/ }).click();
    await heading(book, 'Курсы · Юсуф');
    await text(book, 'За эту неделю завершённых уроков пока нет.');
    assert.equal(await book.locator('.report-item').count(), 0);
    assert.equal(await book.getByText('Алиф и ба', { exact: true }).count(), 0);
  }
  console.log('Passed: both themes, separate children, 14 ordered letter pairs, assignment and offline letters through parent reports.');
});
