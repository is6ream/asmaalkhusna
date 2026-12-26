require('./isles-utils.cjs').run(async ({ phone, assert, api, guest }) => {
  const free = process.argv.includes('--no-people'),
    exhaust = process.argv.includes('--empty');
  const s = await guest('child');
  if (free)
    await api(
      s,
      '/me/game-preferences',
      { expectedVersion: 0, sound: false, people: false, timeZone: 'UTC', avatars: true, downloads: true },
      'PUT'
    );
  const { p, hit, btn, shot, see } = await phone(s);
  const at = async name => p.locator('[data-scene="' + name + '"]').waitFor();
  const snap = async n =>
    shot((process.argv.includes('--compact') ? 'compact-' : '') + (free ? 'off-' : '') + n);
  const check = () => hit('Проверить ответ');
  async function shells() {
    const cues = [];
    for (const name of ['Левая ракушка', 'Правая ракушка']) {
      const got = p.waitForResponse(r => r.url().includes('/shells/'), { timeout: 4000 });
      await btn(name);
      cues.push((await (await got).json()).cue);
    }
    if (cues[0] === 'rahman-name') await btn('Левая ракушка');
    await p.locator('.is-foot .gold').click();
  }
  await hit('Начать');
  await at('intro');
  await snap('06');
  await hit('Начать путешествие');
  await at('boat');
  await snap('07');
  await btn('Бирюзовая');
  await hit('Плыть налево');
  await hit('Плыть к ракушкам');
  await at('shells');
  await snap('08');
  await shells();
  await at('path');
  await snap('09');
  const { width, height } = p.viewportSize();
  await p.mouse.move(width * 0.5, height * 0.58);
  await p.mouse.down();
  await p.mouse.move(width * 0.2, height * 0.38, { steps: 10 });
  await p.mouse.up();
  await at('apple');
  await snap('10');
  await hit('Смелый');
  await check();
  await see('Вспомни, что значит имя Ар-Рахман.');
  assert.equal((await api(s, '/me/energy')).hearts, 5);
  await snap('12');
  await hit('Милостивый');
  await snap('11');
  await check();
  await at('apple-done');
  await snap('13');
  await hit('К мосту');
  await at('bridge');
  await snap('14');
  await hit('Плыть к аркам');
  await at('arches');
  await snap('15');
  await hit('Подсказка');
  await p.locator('.is-clue').waitFor();
  await snap('16');
  await hit('Ко всем');
  await hit('Плыть налево');
  await at('arches-done');
  await snap('17');
  await hit('К пристани');
  await at('care');
  await snap('18');
  await hit('Плед');
  await hit('Плыть налево');
  await at('recall');
  await snap('19');
  await hit('Вернуться домой');
  await at('gratitude');
  await hit('Еду');
  await snap('20');
  await hit('Поблагодарить за еду');
  await at('dua');
  await snap('21');
  await hit('Арабский');
  assert(await p.locator('.is-prayer[dir=rtl]').count());
  await snap('22');
  await hit('Транскрипция');
  await snap('23');
  await hit('Сахих ат-таргиб · № 1821');
  await snap('24');
  await hit('Вернуться к дуа');
  await hit('К вопросам');
  await snap('69');
  await hit('Ответить на вопросы');
  await at('sound');
  await snap('70');
  await shells();
  await at('meaning');
  await p.reload();
  await hit('Начать');
  await at('meaning');
  for (let i = 4; i >= (exhaust ? 0 : 4); i--) {
    await hit('Смелый');
    const result = p.waitForResponse(r => r.url().endsWith('/actions'), { timeout: 5000 });
    await check();
    assert.equal((await (await result).json()).energy.hearts, i);
  }
  if (exhaust) {
    await see('Ответы сохранены');
    await snap('76');
    await hit('Потренироваться');
    await see('Тренировка');
    await snap('77');
    await hit('К вопросам');
    await at('sound');
    await shells();
    await at('meaning');
  } else await see('Вспомни, что значит имя Ар-Рахман.');
  await hit('Милостивый');
  await snap('71');
  await check();
  await at('mercy');
  await snap('72');
  if (!exhaust) {
    await hit('Только к людям');
    await check();
    await see(free ? 'Вспомни яблоню' : 'Вспомни котят');
    await snap('73');
    await hit('Попробовать ещё раз');
  }
  await hit('Ко всем');
  await check();
  if (!exhaust) {
    await see('Получить награду');
    await snap('75');
  }
  await hit(exhaust ? 'Завершить занятие' : 'Получить награду');
  if (exhaust) {
    await see('Ты вспомнил имя!');
    assert.equal((await api(s, '/me/island')).balance, 0);
    // Compress only the read-only UI clock. No test credit or response is submitted.
    let checks = 0;
    await p.route('**/api/v1/me/energy', async r => {
      const response = await r.fetch(),
        energy = await response.json();
      const hearts = checks++ === 0 ? 0 : 1;
      await r.fulfill({
        response,
        json: {
          ...energy,
          hearts,
          nextRefillAt: new Date(Date.parse(energy.serverTime) + (hearts ? 3600000 : 1800)).toISOString(),
        },
      });
    });
    await p.reload();
    await hit('Начать');
    await see('Ответы сохранены');
    await see('Сердечко вернулось!');
    await shot('78');
    await hit('Ответить на вопрос');
    await at('meaning');
    assert.equal((await api(s, '/me/energy')).hearts, 0);
    return;
  }
  await see('+10 монет');
  await snap('win');
  await hit('Открыть коллекцию');
  await see('Значок «Первый росток»');
  await snap('28');
  await hit('На карту');
  await see('Повторить');
  assert.equal((await api(s, '/me/island')).balance, 10);
  await see('Урок «Ар-Рахман» пройден');
  await snap('26');
  await btn('Скрыть награду');
  await snap('27');
  await btn('Сердечки');
  await see('3 из 5');
  await snap('68');
  await hit('Понятно');
});
