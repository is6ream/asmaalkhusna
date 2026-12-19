// Display-only fixtures. No invented credits are submitted to the server.
const { finish } = require('./isles-seed.cjs');
require('./isles-utils.cjs').run(async ({ phone, assert, api, guest }) => {
  const s = await guest('child');
  await finish(api, s);
  const { p, hit, btn, shot, see } = await phone(s);
  let levels, balance;
  const modify = (pattern, fn) =>
    p.route('**/api/v1' + pattern, async r => {
      const response = await r.fetch();
      assert(response.ok());
      const json = await response.json();
      await r.fulfill({ response, json: fn(json) });
    });
  await modify('/me/island', result => ({ ...result, levels, balance }));
  const open = async ([house, aircraft, pool, island, landscape], coins) => {
    levels = { house, aircraft, pool, island, landscape };
    balance = coins;
    await hit('Мой остров');
    await see('Улучшения');
    assert.equal(await p.locator('.is-upgrades>button').count(), 5);
  };
  for (const [id, branches, coins] of [
    ['42', [2, 1, 1, 0, 1], 30],
    ['43', [3, 3, 2, 2, 3], 80],
    ['44', [5, 5, 4, 4, 5], 40],
    ['45', [5, 5, 5, 5, 5], 40],
  ]) {
    await open(branches, coins);
    await shot(id);
    if (id === '45') {
      await btn('Бассейн');
      await see('Максимальный уровень');
      await hit('Вернуться на остров');
    }
    await btn('Назад');
  }
  for (const [id, branches, coins, title] of [
    ['36', [2, 1, 1, 0, 1], 30, 'Дом'],
    ['38', [4, 5, 4, 4, 5], 40, 'Бассейн'],
    ['39', [3, 3, 2, 3, 3], 80, 'Остров'],
    ['40', [3, 3, 2, 3, 3], 80, 'Ландшафт'],
  ]) {
    await open(branches, coins);
    await p.locator('.is-upgrades').getByRole('button', { name: title, exact: true }).click();
    await shot(id);
    if (id === '38') {
      await p.getByRole('button', { name: /Как накопить/ }).click();
      await see('Цена каждого уровня');
      await hit('Понятно');
    }
    await hit('Вернуться на остров');
    await btn('Назад');
  }
  await modify('/me/collection', data => ({ ...data, review: { ...data.review, due: true } }));
  await hit('Повторить');
  await hit('Найти имя на слух');
  await see('Послушать ответ');
  await shot('25');
  assert.equal((await api(s, '/me/island')).balance, 10);
});
