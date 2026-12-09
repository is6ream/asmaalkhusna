const { playGift } = require('./gift-gestures.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.BOOK_TEST_URL;
const output = process.env.BOOK_TEST_OUTPUT;
const timeout = { timeout: 14_000 };
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click(timeout);
const visible = (page, name) => page.getByText(name, { exact: true }).waitFor(timeout);
const heading = (page, name) => page.getByRole('heading', { name, exact: true }).waitFor(timeout);
const fill = (page, name, value) => page.getByLabel(name, { exact: true }).fill(value);
async function screenshot(page, file) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path: path.join(output, file), fullPage: true});
}

(async () => {
  const browser = await chromium.launch({channel: process.env.BOOK_BROWSER_CHANNEL, headless: true});
  try {
    const adultContext = await browser.newContext({ viewport: { width:390, height:844 } });
    const childContext = await browser.newContext({ viewport: { width:390, height:844 }, isMobile: true, hasTouch: true });
    const adult = await adultContext.newPage();
    const child = await childContext.newPage();
    const errors = [];
    for (const page of [adult, child]) {
      page.setDefaultTimeout(14_000);
      page.on('pageerror', failure => errors.push(failure.message));
      page.on('response', response => {
        if (response.status() >= 400 && response.url().includes('/art/')) errors.push('Missing artwork');
      });
    }

    await adult.goto(origin);
    await screenshot(adult, 'Вход.png');
    await adult.goto(origin + '?mode=parent&access=login');
    await fill(adult, 'Электронная почта', process.env.BOOK_TEST_LOGIN);
    await fill(adult, 'Пароль', process.env.BOOK_TEST_PASSWORD);
    await click(adult, 'Войти');
    await click(adult, 'Создать семью');
    for (const name of ['Юсуф', 'Алия']) {
      await click(adult, 'Добавить ребёнка');
      await fill(adult, 'Имя ребёнка', name);
      await click(adult, 'Сохранить профиль');
      await adult.getByRole('button', { name: new RegExp(name), pressed: true }).waitFor(timeout);
    }
    await adult.getByRole('button', {name: /Юсуф/}).click(timeout);
    await click(adult,'Дать задание');

    await heading(adult, 'Новое письмо');
    await screenshot(adult, 'Отправка письма.png');
    await click(adult, 'Отправить письмо');
    await visible(adult, 'Назначено');
    await click(adult, 'Получить код для ребёнка');
    const code = await adult.getByLabel('Одноразовый код').inputValue();
    assert.ok(code.length >= 32);

    await child.goto(origin + '?mode=child&access=pair');
    await fill(child, 'Код от родителя', code);
    await click(child, 'Войти');
    await heading(child, 'Карта имён');
    await button(child, 'Открыть задание').waitFor();
    await screenshot(child, 'Карта ребёнка.png');
    await click(child,'Меню книги');
    await click(child,'Настройки');
    const auto = child.getByRole('checkbox',{name:/Автоскачивание уроков/});
    assert.ok(await auto.isChecked());
    await auto.uncheck();
    await child.reload();
    await click(child,'Меню книги');
    await click(child,'Настройки');
    assert.equal(await auto.isChecked(),false);
    await click(child,'Вернуться');
    let packages = 0;
    child.on('request', req => { if (/\/attempts\/[^/]+\/offline$/.test(req.url())) packages++; });
    await click(child,'Мой профиль');
    await button(child,'Открыть письмо').waitFor();
    await screenshot(child, 'Профиль с письмом.png');
    await click(child,'Открыть письмо');
    await heading(child,'Письма от семьи');
    await screenshot(child, 'Письмо от семьи.png');
    await click(child,'Начать урок');
    await button(child, 'Открыть историю').waitFor();
    await screenshot(child, 'Карточка имени.png');
    await click(child, 'Открыть историю');
    await heading(child, 'После дождя');
    await click(child, 'Играть в «Найди пять благ»');
    await visible(child, '0 из 5');
    await click(child, 'Подсказка');
    await child.getByRole('status').waitFor();

    const commandKeys = [];
    await child.route('**/me/attempts/*/actions', async route => {
      const request = route.request();
      const data = request.postDataJSON();
      if (data.choiceId !== 'rain') { await route.continue(); return; }
      commandKeys.push(request.headers()['idempotency-key']);
      if (commandKeys.length === 1) {
        const committed = await route.fetch();
        assert.equal(committed.status(), 200);
        await route.abort();
      } else {
        await route.continue();
      }
    });
    await playGift(child,'Капля');
    await child.getByRole('alert').waitFor();
    await playGift(child,'Капля');
    await visible(child, '1 из 5');
    assert.equal(packages,0);
    assert.equal(commandKeys.length, 2);
    assert.ok(commandKeys[0] && commandKeys[0] === commandKeys[1]);
    await click(child, 'Следующая находка');
    await click(child, 'На карту');
    await child.reload();
    await click(child, 'Продолжить урок');
    await visible(child, '1 из 5');

    await click(child, 'Настройки');
    await click(child, 'Сад после дождя');
    await child.getByRole('checkbox', {name:/Показывать людей и животных/}).uncheck();
    await click(child, 'Вернуться');
    await visible(child, '1 из 5');
    await screenshot(child, 'Игровая сцена.png');
    for (const [label, count] of [['Яблоко',2],['Плед',3],['Кувшин',4],['Одеяло',5]]) {
      await playGift(child,label);
      await visible(child, count + ' из 5');
      await click(child, count < 5 ? 'Следующая находка' : 'Посмотреть все находки');
    }
    await click(child, 'Играть в «Спасибо, Ар-Рахман!»');
    assert.equal(await button(child, 'Сохранить ответ').isDisabled(), true);
    await click(child, 'Солнце');
    await click(child, 'Сохранить ответ');
    await visible(child, '2 из 2');
    await click(child, 'Завершить урок');
    await heading(child, 'Первая награда');
    await screenshot(child, 'Награда.png');
    await click(child, 'Открыть коллекцию');
    await heading(child, 'Моя коллекция');
    await visible(child, 'Открыто 1 из 99 имён');
    await visible(child, 'Первый росток');
    await button(child, 'Послушать имя').waitFor();
    await child.waitForFunction(() => document.querySelector('.sprout-stage img')?.naturalWidth > 0);
    await child.setViewportSize({ width: 390, height: 812 });
    await screenshot(child, 'Коллекция — Сад после дождя.png');
    await click(child, 'На карту');
    await heading(child, 'Мой сад');
    await visible(child, 'Пройдено 1 из 9');
    await child.setViewportSize({ width: 390, height: 844 });
    await child.waitForFunction(() => document.querySelector('.trail-disc img')?.naturalWidth > 0);
    await screenshot(child, 'Солнечная тропинка — после.png');
    await click(child, 'Ар-Рахман — Пройдено');
    await heading(child, 'Моя коллекция');
    await click(child, 'На карту');
    await click(child, 'Почему Ар-Рахим закрыт');
    await visible(child, 'Урок пока готовится.');
    await click(child, 'На карту');
    await click(child, 'Посмотреть значок');
    await visible(child, 'Милостивый');
    await child.setViewportSize({ width: 320, height: 640 });
    assert.equal(await child.evaluate(() => document.documentElement.scrollWidth), 320);

    await click(adult, 'Обновить отчёт');
    await visible(adult, 'Выполнено');
    await click(adult, 'Скрыть код');
    assert.equal(await adult.getByLabel('Одноразовый код').count(), 0);
    await adult.locator('.report-item summary').filter({ hasText: 'Ар-Рахман' }).click();
    await visible(adult, 'Выбор благодарности — Солнце');
    await screenshot(adult, 'Отчёт родителя.png');
    await adult.getByRole('button', { name: /Алия/ }).click(timeout);
    await visible(adult, 'За эту неделю завершённых уроков пока нет.');
    assert.equal(await adult.getByText('Выполнено', { exact:true }).count(),0);
    await child.reload();
    await heading(child, 'Мой сад');
    assert.deepEqual(errors, []);
    console.log('Passed: separate parent/child sessions, two profiles, assignment, resume, lost response, appearance, reward, closed next lesson and correct weekly report.');
  } finally { await browser.close(); }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
