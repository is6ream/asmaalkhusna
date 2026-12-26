const { playGift } = require('./gift-gestures.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const origin = process.env.BOOK_TEST_URL;
const out = path.join(process.env.BOOK_TEST_OUTPUT, 'offline');
const button = (p, name) => p.getByRole('button', { name, exact: true });
const text = (p, name) => p.getByText(name, {exact:true}).waitFor();
const heading = (p, name) => p.getByRole('heading', { name, exact: true }).waitFor();
const click = (p, name) => button(p,name).click();
const fill = (p,name,value) => p.getByLabel(name,{exact:true}).fill(value);
const matchSync = req => req.url().endsWith('/sync') && req.method() === 'POST';

(async () => {
  await fs.mkdir(out, {recursive:true});
  const browser = await chromium.launch({ channel: process.env.BOOK_BROWSER_CHANNEL, headless:true });
  try {
    const parentContext = await browser.newContext({viewport:{width:390,height:844}});
    const childContext = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p = await parentContext.newPage();
    const c = await childContext.newPage();
    p.setDefaultTimeout(20_000);
    c.setDefaultTimeout(20_000);
    const errors = [];
    c.on('pageerror', failure => errors.push(failure.message));
    c.on('response', response => {
      if (response.status() >= 400 && response.url().includes('/art/')) errors.push('Missing offline artwork');
    });
    await p.goto(origin + '?mode=parent&access=login');
    await fill(p,'Электронная почта',process.env.BOOK_TEST_LOGIN);
    await fill(p,'Пароль',process.env.BOOK_TEST_PASSWORD);
    await click(p,'Войти');
    await click(p,'Создать семью');
    for (const name of ['Юсуф','Алия']) {
      await click(p,'Добавить ребёнка');
      await fill(p,'Имя ребёнка',name);
      await click(p,'Сохранить профиль');
      await p.getByRole('button',{name:new RegExp(name),pressed:true}).waitFor();
    }
    await p.getByRole('button',{name:/Юсуф/}).click();
    await click(p,'Дать задание');

    await click(p,'Отправить письмо');
    await text(p,'Назначено');
    await click(p,'Получить код для ребёнка');
    const code = await p.getByLabel('Одноразовый код').inputValue();
    await click(p,'Скрыть код');
    await c.goto(origin + '?mode=child&access=pair');
    await fill(c,'Код от родителя',code);
    await click(c,'Войти');
    await click(c,'Открыть задание');
    await click(c,'Начать урок');
    assert.equal(await button(c,'Скачать урок для офлайна').count(),0);
    await text(c,'Урок скачан.');
    await c.waitForFunction(() => !!navigator.serviceWorker.controller);
    await click(c,'Настройки');
    await c.getByRole('checkbox',{name:/Автоскачивание уроков/}).uncheck();
    await click(c,'Вернуться');
    assert.ok(await c.evaluate(async () => (await caches.keys()).some(name=>name.startsWith('zungara-book-shell-'))));

    await childContext.setOffline(true);
    const reload = await c.reload({waitUntil:'domcontentloaded'});
    assert.ok(reload.fromServiceWorker(), 'offline navigation must go through the service worker');
    await text(c,'Урок доступен без интернета.');
    await click(c,'Продолжить урок');
    await click(c,'Открыть историю');
    await heading(c,'После дождя');
    const audio = c.locator('audio');
    await audio.waitFor({state:'attached'});
    const audioFetch = c.waitForResponse(response => response.url().includes('/media/lessons/'));
    await click(c,'Послушать');
    const reply = await audioFetch;
    assert.ok(reply.fromServiceWorker() && [200,206].includes(reply.status()), 'lesson audio must be served from cache');
    await c.waitForFunction(() => document.querySelector('audio')?.currentTime > 0);
    await click(c,'Играть в «Найди пять благ»');
    await text(c,'0 из 5');
    await click(c,'Подсказка');
    await c.getByRole('status').filter({hasText:'Возьми голубую каплю под облаком. Отпусти её над растением.'}).waitFor();
    await playGift(c,'Капля',{miss:true});
    await text(c,'0 из 5');
    await playGift(c,'Капля',{photo:path.join(out,'Капля у цветка.png')});
    await text(c,'1 из 5');
    await click(c,'Следующая находка');
    await c.reload({waitUntil:'domcontentloaded'});
    await click(c,'Продолжить урок');
    await text(c,'1 из 5');
    await click(p,'Обновить отчёт');
    await text(p,'За эту неделю завершённых уроков пока нет.');

    const replies = [];
    const collect = response => { if (matchSync(response.request()) && response.ok()) replies.push(response); };
    c.on('response',collect);
    const partial = c.waitForResponse(async response => matchSync(response.request()) && response.ok() &&
      (await response.json()).attempt.currentStep?.selectedChoiceIds.includes('rain'));
    await childContext.setOffline(false);
    const partialResponse = await partial;
    assert.equal(partialResponse.status(),200);
    const progress = await partialResponse.json();
    c.off('response',collect);
    const batches = await Promise.all(replies.map(response => response.json()));
    assert.deepEqual(batches.flatMap(batch => batch.outcomes),['hint','recorded']);
    assert.equal(progress.completion,null);
    assert.deepEqual(progress.attempt.currentStep.selectedChoiceIds,['rain']);
    await childContext.setOffline(true);
    for (const [action,last] of [['Яблоко',false],['Девочка',false],['Мягкая щётка',false],['Одеяло',true]]) {
      await playGift(c,action,{photo:action === 'Яблоко' ? path.join(out,'Яблоко у корзины.png') : undefined});
      if (last) await click(c,'Посмотреть все находки'); else await click(c,'Следующая находка');
    }
    await click(c,'Играть в «Спасибо, Ар-Рахман!»');
    const pictures = c.locator('.thanks-options img');
    assert.equal(await pictures.count(),4);
    await pictures.evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await click(c,'Солнце');
    await click(c,'Сохранить ответ');
    await click(c,'Завершить урок');
    await heading(c,'Урок пройден');
    assert.equal(await c.evaluate(() => navigator.onLine), false, 'touch gestures must preserve the offline context');
    await text(c,'Ответы сохранены на устройстве.');
    assert.equal(await c.getByRole('heading',{name:'Первая награда'}).count(),0);
    await c.screenshot({path:path.join(out,'Урок сохранён без сети.png'),fullPage:true});
    await click(p,'Обновить отчёт');
    await text(p,'За эту неделю завершённых уроков пока нет.');

    await c.reload({waitUntil:'domcontentloaded'});
    await click(c,'Посмотреть статус урока');
    await heading(c,'Урок пройден');
    const submissions = [];
    let committed;
    await c.route('**/me/attempts/*/sync', async route => {
      submissions.push({key:route.request().headers()['idempotency-key'],body:route.request().postDataJSON()});
      if (submissions.length === 1) {
        const response = await route.fetch();
        assert.equal(response.status(),200);
        committed = await response.json();
        await route.abort();
      } else {
        await route.continue();
      }
    });
    const failed = c.waitForEvent('requestfailed', { predicate: matchSync });
    await childContext.setOffline(false);
    try {
      await failed;
      assert.ok(committed?.completion.assignmentFulfilled && committed?.completion.firstCredit);
      await heading(c,'Первая награда');
    } catch (error) {
      console.error('Completion sync diagnostic', { sends: submissions.length, committed: !!committed,
        online: await c.evaluate(()=>navigator.onLine), screen: await c.locator('main').innerText() });
      throw error;
    }
    assert.equal(submissions.length,2);
    assert.ok(submissions[0].key);
    assert.deepEqual(submissions[0],submissions[1]);
    await click(c,'Открыть коллекцию');
    await heading(c,'Моя коллекция');
    await c.waitForFunction(async () => !!await caches.match('/art/rewards/first-sprout.webp'));
    await click(c,'На карту');
    await text(c,'Пройдено 1 из 9');
    await c.waitForFunction(async () => !!await caches.match('/art/paper-bookmarks.webp'));
    await click(c,'Меню книги');
    await click(c,'Настройки');
    await click(c,'Сад после дождя');
    await click(c,'Вернуться');
    await childContext.setOffline(true);
    await c.reload({waitUntil:'domcontentloaded'});
    await text(c,'Пройдено 1 из 9');
    await button(c,'Ар-Рахман — Пройдено').waitFor();
    await c.waitForFunction(() => document.querySelector('.trail-background')?.naturalWidth > 0);
    await click(c,'Посмотреть значок');
    await heading(c,'Моя коллекция');
    await text(c,'Первый росток');
    await c.waitForFunction(() => document.querySelector('.sprout-stage img')?.naturalWidth > 0);
    await childContext.setOffline(false);
    await click(p,'Обновить отчёт');
    await text(p,'Выполнено');
    await p.locator('.report-item summary').click();
    await text(p,'Выбор благодарности — Солнце');
    await p.getByRole('listitem').filter({hasText:'Дождь'}).getByText('· с подсказкой',{exact:true}).waitFor();
    assert.equal(await p.locator('.report-item').count(),1);
    assert.equal(await p.locator('.report-item li').count(),6);
    await p.screenshot({path:path.join(out,'Результат в отчёте родителя.png'),fullPage:true});
    await p.getByRole('button',{name:/Алия/}).click();
    await text(p,'За эту неделю завершённых уроков пока нет.');
    await click(p,'Получить код для ребёнка');
    const siblingCode = await p.getByLabel('Одноразовый код').inputValue();
    const sibling = await childContext.newPage();
    await sibling.goto(origin + '?mode=child&access=pair');
    await fill(sibling,'Код от родителя',siblingCode);
    await click(sibling,'Войти');
    await heading(sibling,'Карта имён');
    await sibling.locator('.bookmark-map-art').waitFor();
    await childContext.setOffline(true);
    await sibling.reload({waitUntil:'domcontentloaded'});
    await sibling.getByRole('alert').filter({hasText:'Для первого открытия урока нужен интернет.'}).waitFor();
    assert.equal(await button(sibling,'Посмотреть статус урока').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Passed: downloaded HTML and audio, real offline reload, persisted answers, partial sync, pending result, idempotent retry after lost response, one reward and one report with six answers for the assigned child only.');
  } finally { await browser.close(); }
})().catch(err=>{ console.error(err); process.exitCode=1; });
