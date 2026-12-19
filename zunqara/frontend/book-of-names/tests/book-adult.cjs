const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const { checkRaisedAction } = require('./platform-helpers.cjs');
const origin = process.env.BOOK_TEST_URL;
const out = path.join(process.env.BOOK_TEST_OUTPUT, 'adult');
const button = (p, name) => p.getByRole('button', { name, exact: true });
const role = (p, name) => p.getByRole('heading', { name, exact: true });
const nav = (p, name) => p.getByRole('navigation', { name: 'Разделы приложения' }).getByRole('button', {name,exact:true});
async function capture(p, file) {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({path: path.join(out, file)});
}
async function login(p, mode = 'adult', user = process.env.BOOK_TEST_LOGIN, password = process.env.BOOK_TEST_PASSWORD) {
  await p.goto(origin + '?mode=' + mode + '&access=login');
  await p.getByLabel('Электронная почта').fill(user);
  await p.getByLabel('Пароль').fill(password);
  await button(p, 'Войти').click();
}
const waitText = (p, text) => p.getByText(text, {exact:true}).waitFor();
const section = (p, title) => p.locator('.azure-part').filter({ hasText: title }).first();
const openFirst = p => p.locator('.azure-name-row').filter({hasText:'Ар-Рахман'}).first().click();
const clickBack = p => button(p, 'Назад').click();
async function finishName(p, expectedCount) {
  await button(p, 'Далее').click();
  await role(p, 'Имя изучено').waitFor();
  await role(p, expectedCount + ' из 99 имён изучено').waitFor();
}

(async () => {
  await fs.mkdir(out, {recursive:true});
  const browser = await chromium.launch({channel: process.env.BOOK_BROWSER_CHANNEL,headless:true});
  try {
    const mobile = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p = await mobile.newPage();
    p.setDefaultTimeout(14_000);
    const errors = [];
    p.on('pageerror', failure => errors.push(failure.message));
    p.on('response', r => {
      if (r.status() >= 400 && r.url().includes('/art/')) errors.push('Missing artwork: ' + r.url());
    });
    await p.goto(origin);
    await capture(p, '01-welcome.png');
    await login(p);
    await role(p, 'Как к вам обращаться?').waitFor();
    await p.getByLabel('Имя или псевдоним').fill('Амин');
    await capture(p, '02-setup.png');
    await button(p, 'Далее').click();
    await role(p, 'Карта имён').waitFor();
    await capture(p, '03-map.png');
    await openFirst(p);
    await role(p,'Разделы имени').waitFor();
    assert.equal(await button(p,'Далее').isDisabled(), true);
    await capture(p, '04-card.png');
    for (const [label, expectedDuration] of [['Послушать произношение имени', 2], ['Слушать значение', 10]]) {
      const loaded = p.waitForResponse(response => response.url().includes('/media/lessons/') &&
        response.headers()['content-type'] === 'audio/wav');
      await button(p,label).click();
      assert.ok((await loaded).ok());
      await p.waitForFunction(max => [...document.querySelectorAll('audio')]
        .some(audio => !audio.paused && audio.currentTime > 0 && audio.duration > 0 && audio.duration < max), expectedDuration);
      await button(p,'Остановить звук').click();
    }
    const boxes = await p.evaluate(() => Object.fromEntries(
      ['.azure-header','.azure-plate','.azure-name-progress','.azure-part-list','.azure-continue','.azure-nav'].map(key=>{
        const {x,y,width,height}=document.querySelector(key).getBoundingClientRect();
        return [key,{x,y,width,height}];
      })));
    await fs.writeFile(path.join(out, 'geometry.json'), JSON.stringify(boxes));
    await button(p, 'Избранное имя').click();
    await p.getByRole('button', {name:'Избранное имя',pressed:true}).waitFor();
    await section(p,'Урок').click();
    await role(p,'Урок').waitFor();
    await capture(p, '05-read.png');
    await button(p, 'В цитатник').click();
    await button(p, 'В цитатнике').waitFor();
    await capture(p, '06-passage.png');
    await nav(p,'Цитатник').click();
    await role(p,'Цитатник').waitFor();
    const quote = p.locator('.azure-quote blockquote');
    assert.equal(await quote.count(), 1);
    assert.ok((await quote.textContent()).includes('Ибн аль-Каййим'));
    await capture(p, '22-quotes.png');
    await button(p,'Открыть в уроке').click();
    await p.locator('.azure-highlight').waitFor();
    assert.ok((await p.locator('.azure-highlight blockquote').textContent()).includes('Ибн аль-Каййим'));
    await button(p,'Прочитано').click();
    await p.locator('.azure-ring').filter({hasText: '1/3'}).waitFor();
    assert.equal(await button(p,'Далее').isDisabled(), true);
    await capture(p, '08-card-one.png');
    await nav(p,'Занятия').click();
    await capture(p, '18-home.png');
    await p.reload();
    await role(p,'Мои занятия').waitFor();
    await checkRaisedAction(p,button(p,'Продолжить'),'rgb(255, 218, 148)','rgb(203, 153, 79)');
    await button(p,'Продолжить').click();
    await role(p,'Урок').waitFor();
    await clickBack(p);
    await section(p,'Корень').click();
    await role(p,'Корень').waitFor();
    await capture(p, '09-root.png');
    await button(p,'Прочитано').click();
    await role(p, 'Разделы имени').waitFor();
    await section(p,'Практика').click();
    await role(p,'Практика').waitFor();
    await capture(p, '11-practice.png');
    await button(p,'Отметить действие в жизни').click();
    await button(p,'Действие отмечено').waitFor();
    await button(p,'Прочитано').click();
    await role(p,'Разделы имени').waitFor();
    await capture(p, '12-card-three.png');
    await finishName(p,1);
    await capture(p, '16-result.png');
    await button(p,'На карту имён').click();
    await p.locator('.azure-name-row').filter({hasText:'Ар-Рахим'}).first().click();
    await waitText(p,'Этот урок пока недоступен.');
    await nav(p,'Календарь').click();
    await role(p, 'Мой календарь').waitFor();
    await button(p,'Назначить себе повторение').click();
    await p.locator('.azure-row').filter({hasText:'Повторить '}).click();
    await waitText(p,'Повторение');
    await capture(p, '19-calendar.png');
    await p.locator('.azure-row').filter({hasText:'Повторение'}).click();
    await p.locator('.azure-choice').first().waitFor();
    const choices = p.locator('.azure-choice');
    const correct = choices.filter({hasText:'Милостивый'});
    const wrong = choices.filter({hasNotText:'Милостивый'}).first();
    await capture(p, '25-quiz.png');
    await wrong.click();
    await waitText(p,'Попробуйте снова. Вспомните значение имени.');
    await correct.click();
    await waitText(p,'Верно. Ар-Рахман — Милостивый.');
    await button(p,'К календарю').click();
    await waitText(p,'Повторено');
    await button(p,'Личный профиль').click();
    await role(p,'Амин').waitFor();
    await capture(p, '26-profile.png');
    await p.locator('.azure-row').filter({hasText:'Избранные имена'}).click();
    await role(p,'Избранные имена').waitFor();
    await capture(p, '23-favorites.png');
    assert.ok(await p.locator('.azure-row').filter({hasText:'Ар-Рахман'}).count());
    await nav(p,'Цитатник').click();
    await button(p,'Убрать из цитатника').click();
    await role(p,'Пока пусто').waitFor();
    await capture(p, '21-empty.png');
    await p.setViewportSize({width:320,height:640});
    await nav(p,'Имена').click();
    await openFirst(p);
    await role(p,'Разделы имени').waitFor();
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320);
    await capture(p, 'card-320.png');
    assert.deepEqual(errors, []);
    console.log('Passed: personal profile, server reading progress, anchor round trip, reload, favorite, practice, completion, locked 02, calendar, quiz and 320px layout');

    const other = await browser.newContext({viewport:{width:390,height:844}});
    const a = await other.newPage();
    a.setDefaultTimeout(20_000);
    await login(a, 'adult', process.env.BOOK_TEST_SECOND_LOGIN, process.env.BOOK_TEST_SECOND_PASSWORD);
    await a.getByLabel('Имя или псевдоним').fill('Рустам');
    await button(a,'Далее').click();
    await openFirst(a);
    await section(a,'Аудиоурок').click();
    await role(a,'Аудиоурок').waitFor();
    const mediaFailures = [];
    a.on('requestfailed', req => {
      if (req.url().includes('/media/lessons/')) mediaFailures.push([req.headers().range,req.failure()?.errorText]);
    });
    const player = a.locator('audio');
    await player.evaluate(async audio => {
      if (!audio.readyState) await new Promise((ok, no) => {
        audio.addEventListener('loadedmetadata', ok, {once:true});
        audio.addEventListener('error', no, {once:true});
      });
      if (!(audio.duration > 150)) throw new Error('Full track not loaded');
    });
    await capture(a,'13-audio.png');

    await player.evaluate(audio => { audio.currentTime = audio.duration - 3; audio.playbackRate = 2; void audio.play().catch(error => { audio.dataset.playError = error.name; }); });
    try {
      await a.waitForFunction(() => document.querySelector('audio')?.ended);
    } catch(error) {
      console.error('Seek playback:', mediaFailures, await player.evaluate(audio => ({
        ready:audio.readyState, end:audio.duration, time:audio.currentTime, paused:audio.paused, seeking:audio.seeking,
        ranges:Array.from({length:audio.seekable.length},(_,i)=>[audio.seekable.start(i),audio.seekable.end(i)]),
        error:audio.error?.message, playError:audio.dataset.playError, network:audio.networkState
      })));
      throw error;
    }
    await button(a,'К карточке имени').click();
    await role(a,'Разделы имени').waitFor();
    assert.ok(await button(a,'Далее').isDisabled(), 'Seeking must not credit the full track');
    await section(a,'Аудиоурок').click();
    const completeAudio = a.waitForResponse(async response => {
      if (!response.url().endsWith('/audio-progress') || !response.ok()) return false;
      const saved = await response.json();
      return saved.complete && saved.coveredMs === saved.durationMs;
    },{timeout:55000});
    void completeAudio.catch(() => {});
    await player.evaluate(async audio => {
      if (!audio.readyState) await new Promise(ok => audio.addEventListener('loadedmetadata',ok,{once:true}));
      audio.currentTime = 0;
      audio.playbackRate = 12;
      await audio.play();
    });
    try {
      await a.getByRole('status').filter({hasText:'Аудиоурок прослушан'}).waitFor({timeout:50_000});
    } catch (error) {
      console.error('Full playback:', await player.evaluate(audio => ({
        time:audio.currentTime, duration:audio.duration, state:audio.readyState, paused:audio.paused, ended:audio.ended,
        played:Array.from({length:audio.played.length},(_,i)=>[audio.played.start(i),audio.played.end(i)]),
        messages:document.querySelector('main')?.innerText
      })));
      throw error;
    }
    await completeAudio;
    await finishName(a,1);
    console.log('Passed: published full audio, seek does not credit skipped parts, full playback grants one credit to an independent account');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
