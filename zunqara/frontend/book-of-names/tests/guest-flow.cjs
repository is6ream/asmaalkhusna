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

async function childLesson(page, started) {
  if (!started) await click(page, 'Начать урок');
  await click(page, /^Открыть историю/);
  await click(page, 'Играть в «Найди пять благ»');
  for (const [index, title] of ['Капля', 'Яблоко', 'Девочка', 'Мягкая щётка', 'Одеяло'].entries()) {
    await playGift(page,title,{keyboard:index % 2 === 0});
    await click(page, index < 4 ? 'Следующая находка' : 'Посмотреть все находки');
  }
  await click(page, 'Играть в «Спасибо, Ар-Рахман!»');
  await click(page, 'Солнце');
  await click(page, 'Сохранить ответ');
  await button(page, 'Завершить урок').or(button(page, 'Далее')).click();
  await heading(page, 'Первая награда');
}

async function sendFamilyLink(page) {
  await label(page, 'Как вас знает ребёнок').fill('Мама');
  await click(page, 'Отправить заявку');
  await text(page, 'Ожидает подтверждения');
}

async function scanWithTelegram(page, id) {
  await page.evaluate(() => {
    window.Telegram = { WebApp: {
      platform: 'android',
      isVersionAtLeast: () => true,
      showScanQrPopup: (_params, callback) => { window.scanResult = callback; },
      closeScanQrPopup: () => { delete window.scanResult; },
    } };
  });
  await click(page, 'Сканировать QR-код');
  assert.equal(await page.evaluate(() => window.scanResult('unrelated QR')),true);
  await text(page,'Это не QR-код ребёнка. Откройте QR-код в разделе «Моя семья» у ребёнка.');
  assert.equal(await label(page,'ID ребёнка').inputValue(),'');
  await click(page, 'Сканировать QR-код');
  assert.equal(await page.evaluate(id => window.scanResult('zungara:child:' + id),id),true);
}

async function scanWithBrowser(page, qr) {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await click(page,'Сканировать QR-код');
  const popup = page.getByRole('dialog',{name:'Сканирование QR-кода'});
  await popup.getByText('Камера недоступна. Выберите фото QR-кода или введите ID вручную.').waitFor();
  await popup.locator('input[type=file]').setInputFiles({name:'child-qr.png',mimeType:'image/png',buffer:qr});
  await popup.waitFor({state:'hidden'});

  // Use the child's rendered QR as a camera frame, including the browser decoder and camera cleanup.
  await page.evaluate(async base64 => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + base64;
    await image.decode();
    navigator.mediaDevices.getUserMedia = async () => {
      const frame = Object.assign(document.createElement('canvas'), { width: 640, height: 480 });
      const context = frame.getContext('2d');
      function draw() {
        context.fillStyle = 'white';
        context.fillRect(0,0,640,480);
        context.imageSmoothingEnabled = false;
        context.drawImage(image,200,120,240,240);
      }
      draw();
      const stream = frame.captureStream(12);
      const interval = setInterval(draw,100);
      const track = stream.getVideoTracks()[0];
      const stop = track.stop.bind(track);
      track.stop = () => { clearInterval(interval); stop(); };
      window.qrCameraTrack = track;
      return stream;
    };
  },qr.toString('base64'));
  await label(page,'ID ребёнка').fill('');
  await click(page,'Сканировать QR-код');
  await page.getByText(/ID считан/).waitFor();
  await popup.waitFor({state:'hidden'});
  await page.waitForFunction(() => window.qrCameraTrack?.readyState === 'ended');
}

module.exports = function verifyGuest(platform) {
  run(async makePage => {
    const adult = await makePage();
    const child = await makePage();
    const childAccount = credentials();
    const adultAccount = credentials();

    await adult.goto(origin);
    if (platform) {
      await adult.setViewportSize({width:320,height:500});
      await heading(adult,'Учимся всей семьёй');
      const start = await button(adult,'Продолжить без аккаунта').boundingBox();
      assert.ok(start && start.y + start.height <= 500,'the guest entry fits on a short phone screen');
      assert.equal(await adult.evaluate(() => document.documentElement.scrollWidth),320);
      await screenshot(adult,'Платформа — вход 320×500.png');
      await adult.setViewportSize({width:414,height:856});
      await screenshot(adult,'25 Первый вход.png');
    }
    let guestRequests = 0;
    adult.on('request', request => { if (request.url().endsWith('/api/v1/sessions/guest')) guestRequests++; });
    await click(adult,'Продолжить без аккаунта');
    await heading(adult,'Выберите режим');
    await button(adult,'Детский режим').waitFor();
    if (platform) await screenshot(adult,'26 Выбор режима.png');
    assert.equal(await button(adult,'Я родитель').count(), 0);
    assert.equal(guestRequests,0);
    await click(adult,platform ? 'К началу' : 'Назад');
    await click(adult,'Продолжить без аккаунта');
    await click(adult,'Взрослый режим');
    await heading(adult,platform ? 'Библиотека' : 'Карта имён');
    if (platform) await button(adult,'Выбрать урок').waitFor();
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
    } else {
      await click(adult,'Семья');
      await button(adult,'Подключить по QR-коду или ID').waitFor();
      await screenshot(adult,'32 Моя семья.png');
    }
    if (platform) await click(adult,'Подключить по QR-коду или ID');
    else {
      await click(adult,'Создать семью');
      await click(adult,'Подключить ребёнка');
    }
    await heading(adult,'Подключить ребёнка');

    await child.goto(origin);
    await click(child,'Продолжить без аккаунта');
    await heading(child,'Выберите режим');
    await click(child,'Детский режим');
    if (platform) {
      await child.setViewportSize({width:320,height:640});
      await heading(child,'Выбери курс');
      await button(child,'Начать урок · Арабские буквы').waitFor();
      await text(child,'Первый урок · Ар-Рахман');
      assert.equal(await child.evaluate(() => document.documentElement.scrollWidth),320);
      await click(child,'К выбору режима');
      await heading(child,'Выберите режим');
      await click(child,'Детский режим');
      await child.setViewportSize({width:414,height:856});
      await button(child,'Начать урок · Имена Аллаха').waitFor();
      await screenshot(child,'Выбор курса ребёнком.png');
      await click(child,'Начать урок · Имена Аллаха');
      await heading(child,'Ар-Рахман');
      assert.equal((await get(child,'/me/learning-entry')).plan.selection,'child');
    } else {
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
    if (!platform) await heading(child,'Карта имён');
    assert.equal(await label(child,'Пароль').count(),0);
    const before = await get(child,'/me/account');
    await childLesson(child, platform);
    await click(child,'Мой профиль');
    if (platform) {
      await button(child,/Имя и возраст/).waitFor();
      await screenshot(child,'28 Профиль ребёнка.png');
      await click(child,/Имя и возраст/);
    } else {
      await click(child,/Для взрослых/);
      await heading(child,'Для взрослых');
      await click(child,'Изменить имя и возраст');
    }
    await label(child,'Имя ребёнка').fill('Алия');
    await label(child,'Возраст').selectOption('3-5');
    await click(child,'Сохранить профиль');
    await heading(child,'Алия');
    const shareId = await label(child,'Твой ID').inputValue();
    assert.equal(shareId,before.publicId);
    assert.notEqual(shareId,before.learnerId);
    const report = `/children/${before.learnerId}/reports/week`;
    await label(adult,'ID ребёнка').fill(shareId);
    await sendFamilyLink(adult);
    await get(adult,report,404);
    await click(adult,'Отозвать заявку');
    await text(adult,'Отозвана');
    await click(child,'Назад');
    await click(child,/Моя семья/);
    const renderedCode = await child.getByRole('img',{name:'QR-код ребёнка'}).screenshot();
    await screenshot(child,'QR-код ребёнка.png');
    if (platform) await scanWithBrowser(adult,renderedCode);
    else await scanWithTelegram(adult,shareId);
    await text(adult,'ID считан. Укажите, как ребёнок вас знает, и отправьте заявку.');
    assert.equal(await label(adult,'ID ребёнка').inputValue(),shareId);
    assert.equal(await adult.getByText('Ожидает подтверждения',{exact:true}).count(),0);
    await screenshot(adult,'Сканирование QR-кода родителем.png');
    await sendFamilyLink(adult);
    await get(adult,report,404);
    await click(child,'Обновить заявки');
    if (platform) {
      await heading(child,'Заявка от семьи');
      await heading(child,'Мама');
    } else await text(child,'Мама хочет подключиться');
    await screenshot(child,'Входящая заявка ребёнку.png');

    if (platform) {
      await click(child,'Назад');
      await click(child,/Аккаунт с помощью взрослого/);
      await click(child,'Создать аккаунт');
      await submitCredentials(child,'Создать аккаунт',childAccount);
      await text(child,'Аккаунт создан. Твой прогресс сохранён.');
      await click(child,'Назад');
      await click(child,/Моя семья/);
    }
    await click(child,'Принять заявку');
    await text(child,platform ? 'Семья подключена. Твои уроки и награды остались на месте.' : 'Семья подключена.');
    await click(adult,'Обновить заявки');
    await text(adult,'Принята');
    await button(adult,platform ? 'Алия' : /Алия.*3–5 лет/).waitFor();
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
    else await heading(freshChild,'Выбери курс');
    await click(freshChild,'Мой профиль');
    await click(freshChild,bookUrl ? /Для взрослых/ : /Аккаунт с помощью взрослого/);
    await click(freshChild,'Войти в свой аккаунт');
    await submitCredentials(freshChild,'Войти',childAccount);
    await heading(freshChild,bookUrl ? 'Карта имён' : 'Моя полка');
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
    await button(freshAdult,platform ? 'Алия' : /Алия.*3–5 лет/).waitFor();
    assert.equal((await get(freshAdult,report)).newLessonCount,1);
    if (platform) {
      await click(freshAdult,/Курс при входе/);
      await freshAdult.getByRole('group', {name:'Курс при входе ребёнка'}).getByRole('button', {name:/Арабские буквы/}).click();
      await click(freshAdult,'Выбрать курс');
      await text(freshAdult,'Открывается при входе');
      await click(freshAdult,'Назначить урок');

      await click(freshAdult,'Отправить задание');
      await text(freshAdult,'Письмо отправлено · Алия.');
      await child.goto(origin + '?mode=child');
      await heading(child,'Полка арабских букв');
      await button(child,'Начать задание · Алиф и ба').waitFor();

      if (bookUrl) {
        await freshChild.goto(bookUrl + '?mode=child');
        await heading(freshChild,'Нужно разрешение родителя');
        await click(freshAdult,'К дневнику семьи');
        await click(freshAdult,/Курс при входе/);
        const allowBook = freshAdult.getByRole('switch', {name:'Разрешить «Книгу имён»'});
        assert.equal(await allowBook.isChecked(), false);
        await allowBook.click();
        await text(freshAdult,'Доступ к «Книге имён» открыт.');
        await freshAdult.getByRole('switch', {name:'Разрешить «Книгу имён»', checked:true}).waitFor();
        await click(freshChild,'Обновить карту');
        await heading(freshChild,'Карта имён');
        await text(freshChild,'Пройдено 1 из 9');
        await click(freshChild,'Повторить урок');
        await heading(freshChild,'Ар-Рахман');
        assert.equal((await get(child,'/me/learning-entry')).plan.activeCourse.code,'letters');
        await allowBook.click();
        await text(freshAdult,'Доступ к «Книге имён» закрыт.');
        await freshAdult.getByRole('switch', {name:'Разрешить «Книгу имён»', checked:false}).waitFor();
        await freshChild.reload();
        await heading(freshChild,'Нужно разрешение родителя');
      }

      const independent = await makePage();
      await independent.goto(origin);
      await click(independent,'Продолжить без аккаунта');
      await click(independent,'Детский режим');
      await click(independent,'Начать урок · Арабские буквы');
      await heading(independent,'Алиф и ба');
      await button(independent,'К заданиям урока').waitFor();
      const entry = await get(independent,'/me/learning-entry');
      assert.equal(entry.plan.selection,'child');
      assert.equal(entry.plan.activeCourse.code,'letters');
      assert.equal(entry.nextAction.kind,'resume');
    } else {
      const catalog = await get(freshAdult,'/me/adult/names');
      assert.equal(catalog.items[0].status,'started');
    }
    console.log(`Passed: ${platform ? 'platform' : 'Book of Names'} guest learning, consent, preserved family and progress after registration, and independent login.`);
  });
};
