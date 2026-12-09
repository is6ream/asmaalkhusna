const {assert,button,click,heading,origin,run,screenshot,text} = require('./platform-helpers.cjs');
const {playGift} = require('./gift-gestures.cjs');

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
    await click(page,'К игре');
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
      await click(page,i===4?'Мои находки':'Следующая находка');
    }
    await heading(page,'Мои находки');
    if (!people) {
      await click(page,'Перелистнуть');
      await click(page,'Солнце');
      await click(page,'Далее');
      await click(page,'Завершить урок');
      await heading(page,'Первая награда');
      await click(page,'Открыть в коллекции');
      await click(page,'На карту');
      await text(page,'Пройдено 1 из 9');
      await button(page,'Почему Ар-Рахим закрыт').waitFor();
      await screenshot(page,'Бумажные закладки — после.png');
      await click(page,'Открыть награду');
      await text(page,'Первый росток');
      await click(page,'На карту');
      await page.setViewportSize({width:320,height:640});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
      await click(page,'Ар-Рахман — Пройдено');
      await heading(page,'Моя коллекция');
    }
    await page.context().close();
  }
  console.log('Passed: garden characters and paper object-only scenes, five accepted moves per mode, two-tap alternative automatic retry after a failed download, bookmark map before/after, locked levels and reward navigation.');
});
