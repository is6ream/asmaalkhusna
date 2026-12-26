require('./isles-utils.cjs').run(async ({ phone, assert, api }) => {
  const { p, btn, hit, see, shot, sessionData } = await phone();
  await shot('A01');
  await hit('Детский режим');
  await see('Острова света');
  await shot('01');
  await hit('Глава 1 · Сады в облаках');
  await shot('02');
  await hit('Уроки 91–99');
  await see('Урок 91 из 99');
  const top = p.locator('.is-scroll');
  await top.evaluate(e => (e.scrollTop = 0));
  await see('Урок 99 из 99');
  await shot('05');
  const last = await p.getByRole('button', { name: '99', exact: true }).boundingBox();
  assert(last.y > 100);
  await btn('99');
  await see('Урок 99');
  await hit('Вернуться к маяку');
  await top.evaluate(e => {
    const pin = [...e.querySelectorAll('.is-high-pin')].find(x => x.innerText.trim() === '7');
    e.scrollTop = pin.offsetTop - e.clientHeight * 0.46;
  });
  await see('Урок 7 из 99');
  await shot('03');
  await hit('К маяку');
  await btn('2');
  await see('Урок 2');
  await shot('04');
  await hit('Вернуться к маяку');
  await btn('Сердечки');
  await see('5 из 5');
  await shot('67');
  await btn('Закрыть');
  await btn('Мой профиль');
  await shot('51');
  await hit('Подключить родителя');
  await see('Мой QR-код');
  await shot('52');
  await btn('Назад');
  await hit('Показывать в игре');
  await p.locator('[aria-checked=false]').first().waitFor();
  assert.equal((await api(await sessionData(), '/me/game-preferences')).peopleVisible, false);
  await hit('Вход и регистрация');
  await see('Создать аккаунт');
  await shot('account');
  await btn('Назад');
  await btn('Назад');
  await hit('Письма');
  await see('Новых писем пока нет');
  await shot('59');
  await hit('На карту');
  await hit('Коллекция');
  await see('Здесь появятся твои значки');
  await shot('28-empty');
  await hit('На карту');
  for (const [width, height] of [
    [320, 568],
    [375, 615],
    [430, 932],
  ]) {
    await p.setViewportSize({ width, height });
    await shot('map-' + width);
    for (const name of ['Ар-Рахман', 'Начать', 'Мой остров', 'Письма', 'Коллекция']) {
      const b = await p.getByRole('button', { name, exact: true }).boundingBox();
      assert(b && b.y > 0 && b.y + b.height <= height, 'hidden ' + name);
    }
  }
});
