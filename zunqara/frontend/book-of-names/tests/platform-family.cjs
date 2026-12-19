const { playGift } = require('./gift-gestures.cjs');
const { assert, origin, button, click, heading, label, text, login, addChild, pair, get, screenshot, run } = require('./platform-helpers.cjs');

async function childActivity(page, name) {
  await click(page,'Письма');
  await page.getByRole('heading', { name:'Ар-Рахман', exact:true }).waitFor();
  const letters = page.getByLabel('Выбери письмо');
  if (await letters.count()) await letters.selectOption({ label:name + ' · Ар-Рахман' });
  await click(page,({'Практика дома':'Открыть задание','Повторение':'Начать повторение','Мир и награды':'Начать прогулку','Аудиоистория':'Слушать историю'})[name]);
  await heading(page,name);
}

run(async makePage => {
  const parent = await makePage();
  const child = await makePage();
  const stranger = await makePage(false);
  for (const page of [parent, child, stranger])
    await page.addInitScript(() => localStorage.setItem('zungara.platform.theme', 'campus'));
  await login(parent, 'parent');
  await click(parent,'Создать семью');
  await addChild(parent,'Алия');
  await text(parent,'Ребёнок может выбрать курс сам.');
  await label(parent,'Курс при входе ребёнка').selectOption({label:'Имена Аллаха'});
  await text(parent,'Активный курс · Имена Аллаха');
  await parent.getByText('Профиль и устройства ребёнка',{exact:true}).click();
  await click(parent,'Редактировать профиль');
  await label(parent,'Возраст').selectOption('3-5');
  await label(parent,'Аватар').selectOption('flower');
  await click(parent,'Сохранить изменения');
  await parent.getByRole('button',{name:/Алия.*3–5 лет/}).waitFor();
  await click(parent,'Дать задание');

  await click(parent,'Отправить письмо');
  await text(parent,'Назначено');
  await text(parent,'Задания и история');
  await parent.getByText('Задания и история',{exact:true}).click();
  await click(parent,'Снять задание');
  await text(parent,'Снято');
  await click(parent,'Дать задание');

  await click(parent,'Отправить письмо');
  await pair(parent, child);
  await heading(child,'Карта имён');
  await child.evaluate(() => {
    const profile = JSON.parse(sessionStorage.getItem('zungara.book.session')).learnerId;
    localStorage.setItem('zungara.companion.' + profile, 'bird');
  });
  await child.reload();
  await heading(child,'Карта имён');
  assert.equal(await button(child,'Выбрать спутника').count(),0);
  await click(child,'Меню книги');
  await click(child,'Настройки');
  await text(child,'С тобой в этой теме — Алия.');
  const savedTheme = child.waitForResponse(r => r.url().endsWith('/me/names-theme') && r.request().method() === 'PUT');
  await click(child,'Сад после дождя');
  assert.equal((await savedTheme).status(), 200);
  await text(child,'С тобой в этой теме — Адам.');
  await click(child,'Вернуться');
  await click(parent,'Дать задание');
  await heading(parent,'Новое письмо');
  await label(parent,'Тип задания').selectOption('audio');
  assert.equal(await parent.getByText('Письмо отправлено · Алия.',{exact:true}).count(), 0);
  await screenshot(parent,'Назначение дела.png');
  await click(parent,'Отправить письмо');
  await text(parent,'Письмо отправлено · Алия.');
  await text(child,'Урок 1 · Задание от родителя');
  await button(child,'Ар-Рахман — От родителя').waitFor();
  await click(child,'Меню сада');
  await button(child,'Настройки').waitFor();
  await child.keyboard.press('Escape');
  await click(child,'Мой профиль');
  await heading(child,'Привет, Алия!');
  await text(child,'Адам');
  await screenshot(child,'Профиль с делом.png');
  await click(child,'Письма');
  await heading(child,'Письма от семьи');
  await screenshot(child,'Дела семьи.png');
  await click(child,'Карта');
  await click(child,'Мой профиль');
  await click(child,'Открыть письмо');
  await click(child,'Начать урок');
  await button(child,'Открыть историю').waitFor();

  const own = await get(child,'/me/learning-entry');
  const id = own.nextAction.attemptId;
  assert.ok(id);
  await get(child,'/families',403);
  await label(parent,'Курс при входе ребёнка').selectOption({label:'Арабские буквы'});
  await text(parent,'Активный курс · Арабские буквы');
  await child.reload();
  await heading(child,'Путь по буквам');
  await get(child,'/me/attempts/' + id,404);
  await label(parent,'Курс при входе ребёнка').selectOption({label:'Имена Аллаха'});
  await text(parent,'Активный курс · Имена Аллаха');
  await child.reload();
  await click(child,'Продолжить урок');
  assert.equal((await get(child,'/me/learning-entry')).nextAction.attemptId,id);
  await click(child,'Открыть историю');
  await click(child,'Настройки');
  await click(child,'Живая книга');
  await click(child,'Вернуться');
  await click(child,'Играть в «Найди пять благ»');
  await click(child,'Подсказка');
  await child.getByRole('status').filter({hasText:'Алия подсказывает'}).waitFor();
  const giftActions = ['Капля','Яблоко','Девочка','Мягкая щётка','Одеяло'];
  for (const [index, title] of giftActions.entries()) {
    await playGift(child,title);
    await click(child,index < giftActions.length - 1 ? 'Следующая находка' : 'Посмотреть все находки');
  }
  await click(child,'Играть в «Спасибо, Ар-Рахман!»');
  await click(child,'Солнце');
  await click(child,'Сохранить ответ');
  await click(child,'Завершить урок');
  await heading(child,'Первая награда');
  await click(child,'Открыть коллекцию');
  await heading(child,'Моя коллекция');
  await text(child,'Первый росток');
  await click(child,'На карту');

  await click(parent,'Обновить отчёт');
  await text(parent,'Выполнено');
  for (const id of ['review','world','home']) {
    await click(parent,'Дать задание');
    await label(parent,'Тип задания').selectOption(id);

    await click(parent,'Отправить письмо');
    await text(parent,'Письмо отправлено · Алия.');
    await button(parent,'Дать задание').waitFor();
  }
  await childActivity(child,'Практика дома');
  await text(child,'За что тебе хочется поблагодарить сегодня?');
  await click(child,'Вернуться к письмам');
  await click(child,'Карта');
  await click(parent,'Дать задание');
  await label(parent,'Тип задания').selectOption('home');
  await click(parent,'Мы поговорили');
  await text(parent,'Семейная практика подтверждена.');
  await click(parent,'Назад');

  await childActivity(child,'Повторение');
  for (let index = 0; index < 6; index += 1) {
    await child.locator('.letter-option:not([disabled])').first().click();
    await click(child,'Проверить');
  }
  await click(child,'Завершить повторение');
  await child.getByRole('status').filter({hasText:'Повторение · результат сохранён'}).waitFor();
  await click(child,'Карта');
  await childActivity(child,'Мир и награды');
  await click(child,'Завершить прогулку');
  await child.getByRole('status').filter({hasText:'Мир и награды · результат сохранён'}).waitFor();
  await click(child,'Карта');
  await childActivity(child,'Аудиоистория');
  await child.waitForFunction(()=>document.querySelector('audio')?.duration>5);
  await child.locator('audio').evaluate(async audio => { audio.playbackRate=4; await audio.play(); });
  await text(child,'Запись прослушана');
  await click(child,'Завершить прослушивание');
  await child.getByRole('status').filter({hasText:'Аудиоистория · результат сохранён'}).waitFor();

  await click(parent,'Обновить отчёт');
  await label(parent,'Вид занятия').selectOption('service');
  assert.equal(await parent.locator('.report-item[data-category=service]').count(),3);
  assert.equal(await parent.locator('.report-item[data-category=lesson]').count(),0);
  assert.deepEqual(await parent.locator('.stats strong').allTextContents(),['0','3']);
  await label(parent,'Вид занятия').selectOption('home');
  assert.equal(await parent.locator('.report-item[data-category=home]').count(),1);
  await label(parent,'Вид занятия').selectOption('all');
  await label(parent,'Период').selectOption('date');
  const dateRequest = parent.waitForResponse(response => response.url().includes('/reports/week?throughDate='));
  await click(parent,'Показать период');
  assert.equal((await dateRequest).status(),200);
  await heading(parent,'Отчёт за выбранный период');
  await parent.locator('.report-item[data-category=home]').waitFor();
  await screenshot(parent,'Семейный отчёт и сервисы.png');
  await click(parent,'Уведомления');
  await heading(parent,'Уведомления');
  await parent.locator('.report-link').first().waitFor();
  const notificationUpdate = parent.waitForResponse(response => response.url().endsWith('/notifications/settings') &&
    response.request().method() === 'PUT');
  await parent.getByRole('checkbox',{name:'Завершённые сервисы'}).uncheck();
  assert.equal((await notificationUpdate).status(),200);
  assert.equal(await parent.getByRole('checkbox',{name:'Завершённые сервисы'}).isChecked(),false);
  await parent.locator('.report-link').first().click();
  await heading(parent,'Отчёт за неделю');

  const families = await get(parent,'/families');
  const [profile] = await get(parent,'/families/' + families[0].id + '/children');
  await login(stranger,'parent',true);
  await heading(stranger,'Семейный дневник');
  await get(stranger,'/children/' + profile.id + '/reports/week',404);
  await get(stranger,'/children/' + profile.id + '/devices',404);
  await stranger.goto(origin+'?mode=platform');
  for (const [service, title] of [['Цитатник','Цитатник'],['Аудиотека','Аудиотека'],['Календарь повторений','Мой календарь']]) {
    await click(stranger,service);
    if (service === 'Цитатник') {
      await heading(stranger,'Как к вам обращаться?');
      await label(stranger,'Имя или псевдоним').fill('Амин');
      await click(stranger,'Далее');
    }
    await heading(stranger,title);
    await stranger.reload();
    await heading(stranger,title);
    await click(stranger,'Личный профиль');
    await click(stranger,'На главную платформы');
    await heading(stranger,'Кампус знаний');
  }
  const childSettings = parent.locator('.parent-child-settings');
  if (await childSettings.getAttribute('open') === null) await childSettings.locator('summary').first().click();
  await parent.getByText('Подключённые устройства',{exact:true}).click();
  await click(parent,'Обновить список устройств');
  await click(parent,'Отозвать доступ');
  await click(parent,'Отключить устройство');
  await text(parent,'Пока нет активных устройств.');
  await child.goto(origin+'?mode=child');
  await heading(child,'Вход для ребёнка');
  console.log('Passed: course switched with draft preserved, profiles, cancel/reassign, all four services, adult service links, report filters, notifications, family permissions and device revocation.');
});
