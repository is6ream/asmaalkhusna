const { playGift } = require('./gift-gestures.cjs');
const { randomUUID } = require('node:crypto');
const { assert, origin, button, click, heading, label, text, get, screenshot, run } = require('./platform-helpers.cjs');

const credentials = () => ({
  login: `browser-${randomUUID()}@example.com`,
  password: 'a long temporary test password',
});

async function submitCredentials(page, form, account) {
  await heading(page, form === 'Войти' ? 'Вход в аккаунт' : form);
  await label(page, 'Электронная почта').fill(account.login);
  await label(page, 'Пароль').fill(account.password);
  await click(page, form);
}

async function childLesson(page) {
  await click(page, 'Начать урок');
  await click(page, 'Открыть историю');
  await click(page, 'Играть в «Найди пять благ»');
  for (const [index, title] of ['Капля', 'Яблоко', 'Девочка', 'Мягкая щётка', 'Одеяло'].entries()) {
    await playGift(page,title,{keyboard:index % 2 === 0});
    await click(page, index < 4 ? 'Следующая находка' : 'Посмотреть все находки');
  }
  await click(page, 'Играть в «Спасибо, Ар-Рахман!»');
  await click(page, 'Солнце');
  await click(page, 'Сохранить ответ');
  await click(page, 'Завершить урок');
  await heading(page, 'Первая награда');
}

async function assignFamilyLink(page, id) {
  await label(page, 'ID ребёнка').fill(id);
  await label(page, 'Как вас знает ребёнок').fill('Мама');
  await click(page, 'Отправить заявку');
  await text(page, 'Ожидает подтверждения');
}

module.exports = function verifyGuest(platform) {
  run(async makePage => {
    const adult = await makePage();
    const child = await makePage();
    const childAccount = credentials();
    const adultAccount = credentials();

    await adult.goto(origin);
    if (platform) await click(adult,'Библиотека');
    let guestRequests = 0;
    adult.on('request', request => { if (request.url().endsWith('/api/v1/sessions/guest')) guestRequests++; });
    await click(adult,'Продолжить без аккаунта');
    await heading(adult,'Выберите режим');
    await button(adult,'Детский режим').waitFor();
    assert.equal(await button(adult,'Я родитель').count(), platform ? 1 : 0);
    assert.equal(guestRequests,0);
    await click(adult,'Назад');
    await click(adult,'Продолжить без аккаунта');
    await click(adult,'Взрослый режим');
    await heading(adult,platform ? 'Библиотека' : 'Карта имён');
    if (platform) await button(adult,'Выбрать курс').waitFor();
    const parentBefore = await get(adult,'/me/account');
    assert.equal(guestRequests,1);
    assert.equal(parentBefore.registered,false);
    assert.equal(await label(adult,'Пароль').count(),0);
    if (!platform) {
      await adult.goto(origin);
      await heading(adult,'Карта имён');
      assert.equal((await get(adult,'/me/account')).learnerId,parentBefore.learnerId);
      assert.equal(guestRequests,1);
      await adult.locator('.azure-name-row').filter({hasText:'Ар-Рахман'}).first().click();
      await adult.locator('.azure-part').filter({hasText:'Урок'}).first().click();
      await click(adult,'Прочитано');
      await adult.locator('.azure-ring').filter({hasText:'1/3'}).waitFor();
      await click(adult,'Личный профиль');
      await click(adult,/^Моя семья/);
    } else await click(adult,'Семья');
    await click(adult,'Создать семью');
    await click(adult,'Подключить по ID');
    await heading(adult,'Подключить ребёнка');

    await child.goto(origin);
    await click(child,'Продолжить без аккаунта');
    await heading(child,'Выберите режим');
    await click(child,'Детский режим');
    if (!platform) {
      await heading(child,'Выбери свой мир');
      const world = child.getByRole('radio', { name: 'Живая книга' });
      const people = child.getByRole('switch', { name: 'Показывать людей и животных' });
      assert.equal(await world.isChecked(),true);
      assert.equal(await people.isChecked(),true);
      await child.getByRole('radio', { name: 'Сад после дождя' }).check();
      await people.uncheck();
      assert.equal(await child.locator('.child-world-garden img').getAttribute('src'),'/art/theme-garden-off-400.webp');
      await people.check();
      await world.check();
      await click(child,'Начать путешествие');
    }
    await heading(child,'Карта имён');
    assert.equal(await label(child,'Пароль').count(),0);
    const before = await get(child,'/me/account');
    await childLesson(child);
    await click(child,'Мой профиль');
    await click(child,/Для взрослых/);
    await heading(child,'Для взрослых');
    await click(child,'Изменить имя и возраст');
    await label(child,'Имя ребёнка').fill('Алия');
    await label(child,'Возраст').selectOption('3-5');
    await click(child,'Сохранить профиль');
    await heading(child,'Алия');
    const shareId = await label(child,'Твой ID').inputValue();
    assert.equal(shareId,before.publicId);
    assert.notEqual(shareId,before.learnerId);
    const report = `/children/${before.learnerId}/reports/week`;
    await assignFamilyLink(adult,shareId);
    await get(adult,report,404);
    await click(adult,'Отозвать заявку');
    await text(adult,'Отозвана');
    await assignFamilyLink(adult,shareId);
    await click(child,'Назад');
    await click(child,/Моя семья/);
    await click(child,'Обновить заявки');
    await text(child,'Мама хочет подключиться');
    await screenshot(child,'Входящая заявка ребёнку.png');

    if (platform) {
      await click(child,'Назад');
      await click(child,/Для взрослых/);
      await click(child,'Создать аккаунт');
      await submitCredentials(child,'Создать аккаунт',childAccount);
      await text(child,'Аккаунт создан. Твой прогресс сохранён.');
      await click(child,'Назад');
      await click(child,/Моя семья/);
    }
    await click(child,'Принять заявку');
    await text(child,'Семья подключена.');
    await click(adult,'Обновить заявки');
    await text(adult,'Принята');
    await button(adult,/Алия.*3–5 лет/).waitFor();
    assert.equal(await button(adult,'Получить код для ребёнка').count(),0);
    const historical = await get(adult,report);
    assert.equal(historical.newLessonCount,1);
    assert.equal(historical.items[0].answers.length,6);
    await screenshot(adult,'Семья после согласия.png');

    if (!platform) {
      await click(child,'Назад');
      await click(child,/Для взрослых/);
      await click(child,'Создать аккаунт');
      await submitCredentials(child,'Создать аккаунт',childAccount);
      await text(child,'Аккаунт создан. Твой прогресс сохранён.');
    }
    assert.equal((await get(child,'/me/account')).learnerId,before.learnerId);
    await click(adult,'Мой профиль');
    await click(adult,'Создать аккаунт');
    await submitCredentials(adult,'Создать аккаунт',adultAccount);
    await text(adult,'Аккаунт создан. Ваш прогресс сохранён.');
    assert.equal((await get(adult,'/me/account')).learnerId,parentBefore.learnerId);

    const freshChild = await makePage();
    const bookUrl = !platform ? origin : process.env.BOOK_TEST_BOOK_URL;
    await freshChild.goto(bookUrl || origin);
    await click(freshChild,'Продолжить без аккаунта');
    await click(freshChild,'Детский режим');
    if (bookUrl) await click(freshChild,'Начать путешествие');
    await click(freshChild,'Мой профиль');
    await click(freshChild,/Для взрослых/);
    await click(freshChild,'Войти в свой аккаунт');
    await submitCredentials(freshChild,'Войти',childAccount);
    await heading(freshChild,'Карта имён');
    await text(freshChild,'Пройдено 1 из 9');
    await click(freshChild,'Мой профиль');
    await click(freshChild,/Моя семья/);
    await text(freshChild,'Семья подключена.');
    assert.equal(await label(freshChild,'Твой ID').inputValue(),shareId);
    await get(freshChild,report,403);

    const freshAdult = await makePage();
    await freshAdult.goto(origin + '?mode=parent');
    await click(freshAdult,'Войти в свой аккаунт');
    await label(freshAdult,'Электронная почта').fill(adultAccount.login);
    await label(freshAdult,'Пароль').fill(adultAccount.password);
    await click(freshAdult,'Войти');
    await button(freshAdult,/Алия.*3–5 лет/).waitFor();
    assert.equal((await get(freshAdult,report)).newLessonCount,1);
    if (platform) {
      const courses = await get(freshAdult,'/catalog/courses');
      const letters = courses.find(course => course.code === 'letters');
      await label(freshAdult,'Курс при входе ребёнка').selectOption(letters.courseId);
      await text(freshAdult,'Активный курс · Арабские буквы');
      await click(freshAdult,'Дать задание');

      await click(freshAdult,'Назначить Алиф и ба');
      await text(freshAdult,'Назначено');
      await child.goto(origin + '?mode=child');
      await heading(child,'Путь по буквам');
      await button(child,'К заданию · Алиф и ба').waitFor();
    } else {
      const catalog = await get(freshAdult,'/me/adult/names');
      assert.equal(catalog.items[0].status,'started');
    }
    console.log(`Passed: ${platform ? 'platform' : 'Book of Names'} guest learning, consent, preserved family and progress after registration, and independent login.`);
  });
};
