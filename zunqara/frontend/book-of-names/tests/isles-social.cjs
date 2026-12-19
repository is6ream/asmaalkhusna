require('./isles-utils.cjs').run(async ({ phone, assert, api, guest }) => {
  const mom = await guest('adult');
  const family = await api(mom, '/families', { timeZone: 'UTC' });
  async function connect(nickname) {
    const k = await guest('child'),
      { publicId } = await api(k, '/me/account');
    await api(mom, '/families/' + family.id + '/link-requests', { publicId, senderName: 'Мама' });
    const [r] = await api(k, '/me/family-link-requests');
    await api(k, '/me/family-link-requests/' + r.id, { accept: true }, 'PUT');
    await api(
      mom,
      '/children/' + k.learnerId + '/social',
      { enabled: true, nickname, sharedCourses: false },
      'PUT'
    );
    return k;
  }
  const a = await connect('Алия'),
    b = await connect('Юсуф');
  const x = await phone(a),
    y = await phone(b);
  for (const h of [x, y]) {
    await h.hit('Мой остров');
    await h.hit('Друзья');
  }
  await x.hit('Создать код');
  const code = await x.p.locator('code.is-code').innerText();
  await y.p.getByLabel('Код друга').fill(code);
  await y.hit('Отправить запрос');
  await y.see('Запрос отправлен');
  await x.btn('Обновить друзей');
  await x.hit('Принять');
  await x.see('Новости друзей');
  await x.shot('47');
  await x.hit('На карту');
  await x.btn('Таблица лидеров');
  await x.see('Одинаковый результат — общее место');
  await x.shot('46');
  await x.p.locator('.is-friends button').filter({ hasText: 'Юсуф' }).click();
  await x.see('В гости на остров');
  await x.shot('48');
  await x.hit('Показать на карте');
  await x.p.locator('.is-friend-label').filter({ hasText: 'Юсуф' }).waitFor();
  await x.shot('49');
  await x.btn('Юсуф');
  await x.see('В гости на остров');
  await x.hit('В гости на остров');
  await x.see('Управлять дружбой');
  await x.p.waitForFunction(() => document.querySelector('.part-house img')?.naturalWidth > 0, null, {
    timeout: 3500,
  });
  await x.shot('50');
  assert((await x.p.locator('.part-house').boundingBox()).width > 65);
  await x.hit('Управлять дружбой');
  await x.hit('Удалить и заблокировать');
  await x.see('Острова света');
  assert.equal((await api(b, '/me/friends')).items.length, 0);
  assert.equal((await api(a, '/me/names/map')).markers.length, 0);
});
