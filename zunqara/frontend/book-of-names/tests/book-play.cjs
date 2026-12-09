const {assert,button,click,heading,origin,run,screenshot,text,checkRaisedAction} = require('./platform-helpers.cjs');
const {playGift} = require('./gift-gestures.cjs');

async function tabsPosition(page, current) {
  const nav = page.getByRole('navigation', { name: 'Детские разделы' });
  await nav.locator('[aria-current="page"]').filter({ hasText: current }).waitFor();
  return nav.evaluate(element => {
    const { top, bottom } = element.getBoundingClientRect();
    return { top, bottom, viewport: window.innerHeight };
  });
}

run(async makePage => {
  for (const [theme,people] of [['Сад после дождя',true],['Живая книга',false]]) {
    const page = await makePage();
    await page.goto(origin+'?mode=child');
    await click(page,'Открыть детский режим');
    await click(page,'Меню книги');
    await click(page,'Настройки');
    await click(page,theme);
    await page.getByRole('checkbox',{name:/Показывать людей и животных/}).setChecked(people);
    const automatic = page.getByRole('checkbox',{name:/Автоскачивание уроков/});
    await automatic.uncheck();
    await click(page,'Вернуться');
    await page.setViewportSize({ width: 375, height: 590 });
    const dock = await tabsPosition(page, 'Карта');
    assert.ok(dock.top > 0 && dock.bottom <= dock.viewport);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction(() => window.scrollY > 0);
    assert.deepEqual(await tabsPosition(page, 'Карта'), dock);
    await click(page,'Письма');
    await heading(page,'Письма от семьи');
    assert.deepEqual(await tabsPosition(page, 'Письма'), dock);
    await text(page,'Новых писем пока нет. Здесь появятся задания от семьи.');
    assert.equal(await button(page,'Заниматься самому').count(),0);
    assert.equal(await button(page,'Хочу сам').count(),0);
    await click(page,'Коллекция');
    await heading(page,'Моя коллекция');
    assert.deepEqual(await tabsPosition(page, 'Коллекция'), dock);
    await click(page,'На карту');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await button(page,'Повторить урок').count(),0);
    let calls = 0;
    await page.route('**/me/attempts/*/offline', async route => {
      calls++;
      if (calls === 1) await route.abort();
      else await route.continue();
    });
    if (theme === 'Сад после дождя') {
      await text(page,'Пройдено 0 из 9');
      await page.waitForFunction(() => document.querySelector('.trail-background')?.naturalWidth > 0);
      await screenshot(page,'Солнечная тропинка — до.png');
      assert.equal(await button(page,'Уровень 3 пока закрыт').isDisabled(),true);
      await button(page,'Начать урок').waitFor();
      await click(page,'Ар-Рахман — Можно начать');
    } else {
      await heading(page,'Карта имён');
      await text(page,'Пройдено 0 из 9');
      assert.equal(await button(page,'Уровень 3 пока закрыт').isDisabled(),true);
      await page.waitForFunction(() => document.querySelector('.bookmark-map-background')?.naturalWidth > 0);
      await screenshot(page,'Бумажные закладки — до.png');
      await click(page,'Почему Ар-Рахим закрыт');
      await text(page,'Урок пока готовится.');
      await click(page,'На карту');
      await click(page,'Ар-Рахман — Можно начать');
    }
    await button(page,'Открыть историю').waitFor();
    assert.equal(calls,0);
    await click(page,'Настройки');
    await automatic.check();
    await click(page,'Вернуться');
    await text(page,'Урок скачан.');
    assert.equal(calls,2,'failed preparation retries in the background');
    await click(page,'Открыть историю');
    await click(page,'Играть в «Найди пять благ»');
    await click(page,'Подсказка');
    const hint = page.getByRole('status').filter({hasText:/капл/i});
    await hint.first().waitFor();
    assert.equal((await hint.allTextContents()).some(line => line.includes('Адам подсказывает')),people);
    if (!people) assert.doesNotMatch((await hint.allTextContents()).join(' '), /Алия|Адам|Птичка/);
    const subjects = ['Капля','Яблоко',people?'Мальчик':'Плед',people?'Мягкая щётка':'Кувшин','Одеяло'];
    for (const [i,subject] of subjects.entries()) {
      await text(page,i+' из 5');
      if (i===2) await screenshot(page,people?'Обними маму.png':'Укрой скамейку.png');
      if (i===4) await screenshot(page,'Одеяло — '+theme+'.png');
      if (i===0) await playGift(page,subject,{touch:true,cancel:true});
      if (i===0 || i===2) {
        await button(page,subject).tap();
        await text(page,i+' из 5');
        await page.locator('.play-target:enabled').tap();
      } else await playGift(page,subject,{touch:true});
      await text(page,(i+1)+' из 5');
      assert.equal(await page.locator('.play-board[data-placed="true"]').count(),1);
      await click(page,i===4?'Посмотреть все находки':'Следующая находка');
    }
    await heading(page,'Мои находки');
    await click(page,'Играть в «Спасибо, Ар-Рахман!»');
    await page.setViewportSize({width:320,height:500});
    const saveThanks = button(page,'Сохранить ответ');
    assert.ok(await saveThanks.isDisabled(), 'choose an answer before saving');
    const answers = page.getByRole('group',{name:'Выбери, за что хочется поблагодарить сегодня.'});
    await answers.getByRole('button',{name:people?'Мама':'Забота мамы',exact:true}).waitFor();
    const pictures = await answers.locator('img').evaluateAll(async images => {
      await Promise.all(images.map(image => image.decode()));
      return images.map(image => image.getAttribute('src'));
    });
    assert.deepEqual(pictures,[
      people?'/art/garden-on-hug.jpg':'/art/paper-off-hug.jpg',
      '/art/play/thanks-spinning-top.webp',
      '/art/play/apple.webp',
      '/art/play/thanks-sun.webp',
    ]);
    await click(page,'Еда');
    await click(page,'Солнце');
    assert.equal(await button(page,'Еда').getAttribute('aria-pressed'),'false');
    assert.equal(await button(page,'Солнце').getAttribute('aria-pressed'),'true');
    const saveBounds = await saveThanks.evaluate(element => ({
      bottom: element.getBoundingClientRect().bottom, viewport: window.innerHeight, scroll: window.scrollY,
    }));
    assert.equal(saveBounds.scroll,0);
    assert.ok(saveBounds.bottom + 12 <= saveBounds.viewport,'the answer button fits with room below it');
    await screenshot(page,'Спасибо, Ар-Рахман — '+theme+'.png');
    await click(page,'Сохранить ответ');
    await page.setViewportSize({width:390,height:844});
    await click(page,'Завершить урок');
    await heading(page,'Первая награда');
    await screenshot(page,'Первая награда — '+theme+'.png');
    await click(page,'Открыть вопрос для семьи');
    await heading(page,'Вопрос для семьи');
    await heading(page,'Какие блага ты заметил сегодня?');
    await screenshot(page,'Вопрос для семьи — '+theme+'.png');
    await click(page,'Назад');
    await heading(page,'Первая награда');
    await click(page,'Открыть коллекцию');
    await click(page,'На карту');
    await text(page,'Пройдено 1 из 9');
    await button(page,'Почему Ар-Рахим закрыт').waitFor();
    await screenshot(page,'Карта с повторением — '+theme+'.png');
    await click(page,'Посмотреть значок');
    await text(page,'Первый росток');
    await page.setViewportSize({width:320,height:500});
    await page.evaluate(() => document.fonts.ready);
    const compactCollectionDock = await tabsPosition(page, 'Коллекция');
    const audioBottom = await button(page,'Послушать имя').evaluate(element => element.getBoundingClientRect().bottom);
    assert.ok(audioBottom + 5 <= compactCollectionDock.top, 'the collection and audio action fit on a short screen');
    await checkRaisedAction(page,button(page,'Послушать имя'),
      theme === 'Живая книга' ? 'rgb(116, 56, 132)' : 'rgb(38, 82, 59)',
      theme === 'Живая книга' ? 'rgb(81, 37, 96)' : 'rgb(23, 58, 42)');
    await click(page,'На карту');
    const compactMapDock = await tabsPosition(page, 'Карта');
    const mapBottom = await page.locator('.sunny-scene, .bookmark-map-art').evaluate(element => element.getBoundingClientRect().bottom);
    assert.ok(mapBottom + 5 <= compactMapDock.top, 'the entire map fits above the dock on a short screen');
    await page.setViewportSize({width:320,height:640});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const smallDock = await tabsPosition(page, 'Карта');
    assert.ok(smallDock.bottom <= smallDock.viewport);
    const repeatBottom = await button(page,'Повторить урок').evaluate(element => element.getBoundingClientRect().bottom);
    assert.ok(repeatBottom <= smallDock.top, 'the sticky menu leaves room for the lesson button');
    await click(page,'Ар-Рахман — Пройдено');
    await heading(page,'Моя коллекция');
    await click(page,'На карту');
    await click(page,'Повторить урок');
    await button(page,'Открыть историю').waitFor();
    await page.context().close();
  }
  console.log('Passed: both themes, gestures, empty family letters, reward and optional family question, and repeating the lesson from the map.');
});
