process.env.IS_BASE ??= 'http://127.0.0.1:18399';
require('./isles-utils.cjs').run(async ({ phone, assert, api, guest }) => {
  const s = await guest('child'),
    mom = await guest('adult');
  const family = await api(mom, '/families', { timeZone: 'UTC' });
  await api(mom, '/families/' + family.id + '/link-requests', {
    publicId: (await api(s, '/me/account')).publicId,
    senderName: 'Мама',
  });
  await api(
    s,
    '/me/family-link-requests/' + (await api(s, '/me/family-link-requests'))[0].id,
    { accept: true },
    'PUT'
  );
  await api(
    s,
    '/me/game-preferences',
    { expectedVersion: 0, sound: false, people: true, avatars: true, downloads: true, timeZone: 'UTC' },
    'PUT'
  );
  const { p, hit, btn, shot, see } = await phone(s);
  p.setDefaultTimeout(11000);
  await hit('Начать');
  await see('Начать путешествие');
  assert(
    await p.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('islands.1.'))),
    'no ticket'
  );
  await p.context().setOffline(true);
  async function shells() {
    await btn('Левая ракушка');
    await btn('Правая ракушка');
    await p.locator('.is-targets button').filter({ hasText: 'Ар-Рахман' }).click();
    await p.locator('.is-foot .gold').click();
  }
  await hit('Начать путешествие');
  await btn('Бирюзовая');
  await hit('Плыть налево');
  await hit('Плыть к ракушкам');
  await shells();
  await btn('Справа');
  await hit('Плыть направо');
  await hit('Милостивый');
  await hit('Проверить ответ');
  await hit('К мосту');
  await hit('Плыть к аркам');
  await hit('Ко всем');
  await hit('Плыть налево');
  await hit('К пристани');
  await hit('Плед');
  await hit('Плыть налево');
  await hit('Вернуться домой');
  await hit('Пропустить');
  await hit('К вопросам');
  await hit('Ответить на вопросы');
  await shells();
  await hit('Смелый');
  await hit('Проверить ответ');
  await see('Вспомни, что значит имя Ар-Рахман.');
  await p.reload();
  await hit('Начать');
  await see('Вопрос 2 из 3');
  await shot('offline-resume');
  await hit('Милостивый');
  await hit('Проверить ответ');
  await hit('Ко всем');
  await hit('Проверить ответ');
  await hit('Получить награду');
  await see('Урок сохранён на устройстве');
  assert.equal((await api(s, '/me/island')).balance, 0);
  await p.context().setOffline(false);
  await see('+10 монет');
  const diary = await api(mom, '/children/' + s.learnerId + '/diary');
  assert.equal(diary.lastSession.proofs[1].errors, 1);
  assert.equal((await api(s, '/me/energy')).hearts, 4);
  assert.equal((await api(s, '/me/island')).balance, 10);
  await p.reload();
  await see('Повторить');
  assert.equal((await api(s, '/me/island')).balance, 10);
});
