require('./isles-utils.cjs').run(async ({ phone, assert, guest, api }) => {
  const audio = process.argv.includes('--audio'),
    s = await guest('adult');
  const { p, hit, btn, shot, see } = await phone(s);
  p.setDefaultTimeout(9500);
  const heading = name => p.getByRole('heading', { name, exact: true }).first().waitFor();
  const enter = name => p.locator('.azure-part').filter({ hasText: name }).first().click();
  const nav = name =>
    p
      .getByRole('navigation', { name: 'Разделы приложения' })
      .getByRole('button', { name, exact: true })
      .click();
  const row = name => p.locator('.azure-row').filter({ hasText: name }).first().click();
  const snap = n => shot('A' + n);
  const name = p.getByLabel('Имя или псевдоним');
  await name.waitFor();
  if (!audio) {
    await snap('02');
    await name.fill('  ');
    await btn('Далее');
    await see('Введите имя или псевдоним.');
    await snap('27');
  }
  await name.fill('Амин');
  await btn('Далее');
  await heading('Карта имён');
  if (!audio) {
    await btn('Личный профиль');
    await row('Избранные имена');
    await heading('Пока пусто');
    await snap('36');
    await nav('Имена');
    await heading('Карта имён');
  }
  if (audio) {
    const current = await api(s, '/me/island');
    await api(
      s,
      '/me/island/settings',
      { autoBuild: false, acknowledge: true, expectedVersion: current.version },
      'PUT'
    );
  }
  await p.locator('.azure-name-row').filter({ hasText: 'Ар-Рахман' }).first().click();
  await heading('Разделы имени');
  if (audio) {
    const outage = r => (r.request().resourceType() === 'media' ? r.abort() : r.continue());
    await p.route('**/*', outage);
    await enter('Аудиоурок');
    await heading('Аудиоурок');
    await heading('Запись не загрузилась');
    await snap('35');
    await p.unroute('**/*', outage);
    await btn('Повторить загрузку');
    const player = p.locator('audio');
    await p.waitForFunction(() => document.querySelector('audio')?.duration > 150);
    await snap('13');
    await player.evaluate(async a => {
      await a.play();
      a.currentTime = a.duration - 3;
    });
    await p.waitForTimeout(600);
    await player.evaluate(a => a.pause());
    await snap('28');
    await btn('К карточке имени');
    await heading('Разделы имени');
    assert(await p.getByRole('button', { name: 'Далее', exact: true }).isDisabled());
    await enter('Аудиоурок');
    await p.waitForFunction(() => document.querySelector('audio')?.duration > 150);
    await player.evaluate(async a => {
      a.currentTime = 0;
      a.playbackRate = 12;
      await a.play();
    });
    await p.getByRole('status').filter({ hasText: 'Аудиоурок прослушан' }).waitFor({ timeout: 58000 });
    assert(await p.locator('.azure-dock').getByRole('button', { name: 'Далее', exact: true }).isEnabled());
    await snap('14');
    await btn('Назад');
    await heading('Разделы имени');
    await snap('15');
  } else {
    await snap('04');
    await btn('Избранное имя');
    await p.getByRole('button', { name: 'Избранное имя', pressed: true }).waitFor();
    await enter('Урок');
    await heading('Урок');
    await snap('05');
    await p.getByRole('button', { name: 'В цитатник', exact: true }).scrollIntoViewIfNeeded();
    await btn('В цитатник');
    await see('В цитатнике');
    await snap('06');
    await nav('Цитатник');
    await heading('Цитатник');
    await snap('22');
    await btn('Открыть в уроке');
    await p.locator('.azure-highlight').waitFor();
    await snap('anchor');
    await p.getByRole('button', { name: 'Прочитано', exact: true }).scrollIntoViewIfNeeded();
    await snap('07');
    await btn('Прочитано');
    await heading('Разделы имени');
    await snap('08');
    await nav('Занятия');
    await heading('Мои занятия');
    await snap('18');
    await p.reload();
    await heading('Мои занятия');
    await btn('Продолжить');
    await heading('Урок');
    await btn('Назад');
    await enter('Корень');
    await heading('Корень');
    await snap('09');
    await btn('Прочитано');
    await heading('Разделы имени');
    await snap('10');
    await enter('Практика');
    await heading('Практика');
    await snap('11');
    await btn('Отметить действие в жизни');
    await see('Действие отмечено');
    await btn('Прочитано');
    await heading('Разделы имени');
    await snap('12');
  }
  await btn('Далее');
  await heading('Имя изучено');
  await heading('1 из 99 имён изучено');
  const island = await api(s, '/me/island');
  if (audio) {
    assert.equal(island.balance, 10);
    assert.equal(island.levels.aircraft, 0);
    await btn('На карту имён');
    await heading('Карта имён');
    await btn('Личный профиль');
    await row('Мой остров');
    await btn('Дом');
    await snap('46');
    await hit('Улучшить за 10 монет');
    await see('Улучшения');
    assert.equal((await api(s, '/me/island')).levels.house, 1);
    assert.equal((await api(s, '/me/island')).balance, 0);
    return;
  }
  assert.equal(island.balance, 0);
  assert.equal(island.levels.aircraft, 1);
  await snap('16');
  await btn('На карту имён');
  await heading('Карта имён');
  await snap('17');
  await p.locator('.azure-name-row').filter({ hasText: 'Ар-Рахим' }).first().click();
  await see('Этот урок пока недоступен.');
  await heading('Карта имён');
  await snap('33');
  await nav('Календарь');
  await heading('Мой календарь');
  await snap('19');
  await btn('Список');
  await heading('Занятия месяца');
  await snap('20');
  await p.locator('.azure-toggle button').first().click();
  await btn('Следующий месяц');
  await see('Занятий на этот день пока нет.');
  await snap('34');
  await btn('Предыдущий месяц');
  await btn('Назначить себе повторение');
  await snap('31');
  await row('Повторить ');
  await see('Повторение');
  await snap('scheduled');
  await row('Повторение');
  const choices = p.locator('.azure-choice');
  await choices.first().waitFor();
  await snap('25');
  await choices.filter({ hasNotText: 'Милостивый' }).first().click();
  await see('Попробуйте снова. Вспомните значение имени.');
  await snap('29');
  await choices.filter({ hasText: 'Милостивый' }).click();
  await see('Верно. Ар-Рахман — Милостивый.');
  await snap('30');
  await btn('К календарю');
  await see('Повторено');
  await snap('32');
  await btn('Личный профиль');
  await row('История');
  await snap('24');
  await btn('Назад');
  await row('Избранные имена');
  await heading('Избранные имена');
  await snap('23');
  // The pilot has only one published edition. Exercise the archived display with the same passage.
  await p.route(
    '**/me/adult/quotes',
    async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: (await response.json()).map(q => ({ ...q, isCurrent: false })) });
    },
    { times: 1 }
  );
  await nav('Цитатник');
  await see('Сохранено из предыдущей редакции.');
  await snap('37');
  await btn('Убрать из цитатника');
  await heading('Пока пусто');
  await snap('21');
  await btn('Личный профиль');
  await row('Мой остров');
  await hit('Открыть мой остров');
  await p.getByRole('switch').waitFor();
  await snap('43');
  await btn('Мои монеты');
  await see('История монет');
  await snap('44');
  const family = await api(s, '/families', { timeZone: 'UTC' });
  const child = await guest('child'),
    key = '/children/' + child.learnerId;
  await api(s, '/families/' + family.id + '/link-requests', {
    publicId: (await api(child, '/me/account')).publicId,
    senderName: 'Мама',
  });
  const [link] = await api(child, '/me/family-link-requests');
  await api(child, '/me/family-link-requests/' + link.id, { accept: true }, 'PUT');
  await require('./isles-seed.cjs').finish(api, child);
  await api(s, key + '/reviews', { message: null, dueDate: null });
  const k = await phone(child);
  await k.hit('Мой остров');
  await k.hit('Моя семья');
  await k.p.locator('.is-parent-home').first().click();
  await k.see('Над домом воздушный шар!');
  await k.shot('64');
  await k.hit('К семье');
  await k.hit('Остров');
  await k.btn('Назад');
  await k.hit('Письма');
  await k.see('Повторим имя Ар-Рахман?');
  await k.shot('60');
  await k.hit('На карту');
  await api(s, key + '/praises', {
    context: 'pair',
    message: 'Как здорово ты объясняешь! Мне понравилось играть вместе.',
  });
  await k.hit('Письма');
  await k.see('Мама тебя похвалила!');
  await k.shot('85');
  assert.equal((await api(child, '/me/island')).balance, 20);
});
