const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const origin = process.env.BOOK_TEST_URL;
const out = path.join(process.env.BOOK_TEST_OUTPUT, 'adult-offline');
const button = (p,name) => p.getByRole('button',{name,exact:true});
const click = (p,name) => button(p,name).click();
const heading = (p,name) => p.getByRole('heading',{name,exact:true}).waitFor();
const nav = (p,name) => p.getByRole('navigation',{name:'Разделы приложения'}).getByRole('button',{name,exact:true}).click();
const part = (p,label) => p.locator('.azure-part').filter({hasText:label}).first().click();
const nameCard = p => p.locator('.azure-name-row').filter({hasText:'Ар-Рахман'}).first().click();
const screenshot = async (p,name) => {
  await p.evaluate(()=>document.fonts.ready);
  await p.screenshot({path:path.join(out,name),fullPage:true});
};
async function setup(p, login, password, name) {
  p.setDefaultTimeout(20_000);
  await p.goto(origin+'?mode=adult&access=login');
  await p.getByLabel('Электронная почта').fill(login);
  await p.getByLabel('Пароль').fill(password);
  await click(p,'Войти');
  await p.getByLabel('Имя или псевдоним').fill(name);
  await click(p,'Далее');
  await nameCard(p);
  assert.equal(await button(p,'Скачать урок для офлайна').count(),0);
  await p.getByText('Доступно без интернета',{exact:true}).waitFor();
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  return p.evaluate(()=>JSON.parse(sessionStorage.getItem('zungara.book.session')).accessToken);
}

async function remote(context, token, resource) {
  const response = await context.request.get(origin + '/api/v1/me/adult/' + resource, {headers:{Authorization:'Bearer '+token}});
  assert.equal(response.status(),200,resource);
  return response.json();
}

(async () => {
  await fs.mkdir(out,{recursive:true});
  const browser = await chromium.launch({ channel: process.env.BOOK_BROWSER_CHANNEL,headless:true });
  try {
    const readContext = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p = await readContext.newPage();
    const errors = [];
    p.on('pageerror', err => errors.push(err.message));
    const key = await setup(p,process.env.BOOK_TEST_LOGIN,process.env.BOOK_TEST_PASSWORD,'Амин');
    const { pronunciation, definitionAudio } = await remote(readContext,key,'names/ar-rahman');
    // Simulate an existing download made before the two short audio tracks were available.
    await p.evaluate(async tracks => {
      const cache = await caches.open('zungara-book-lesson-media-1');
      await Promise.all(tracks.map(track => cache.delete(track)));
      await new Promise((resolve,reject) => {
        const opening = indexedDB.open('zungara-book-offline',1);
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const db = opening.result;
          const transaction = db.transaction('downloads','readwrite');
          const items = transaction.objectStore('downloads').openCursor();
          transaction.oncomplete = () => { db.close(); resolve(); };
          transaction.onerror = () => { db.close(); reject(transaction.error); };
          items.onsuccess = () => {
            const item = items.result;
            if (!item) return;
            if (item.key.startsWith('adult/')) {
              const saved = item.value;
              delete saved.shortAudioCached;
              delete saved.lesson.pronunciation;
              delete saved.lesson.definitionAudio;
              item.update(saved);
            }
            item.continue();
          };
        };
      });
    }, [pronunciation.url,definitionAudio.url]);
    await p.reload();
    await nameCard(p);
    await p.waitForFunction(async urls => (await Promise.all(urls.map(url => caches.match(url)))).every(Boolean),
      [pronunciation.url,definitionAudio.url]);
    await readContext.setOffline(true);
    assert.ok((await p.reload({waitUntil:'domcontentloaded'})).fromServiceWorker());
    await heading(p,'Карта имён');
    await nameCard(p);
    await part(p,'Урок');
    await heading(p,'Урок');
    await click(p,'В цитатник');
    await button(p,'В цитатнике').waitFor();
    await nav(p,'Цитатник');
    await heading(p,'Цитатник');
    assert.equal(await p.locator('.azure-quote blockquote').count(),1);
    await screenshot(p,'Цитатник без сети.png');
    await click(p,'Открыть в уроке');
    await p.locator('.azure-highlight').waitFor();
    await click(p,'Прочитано');
    await p.locator('.azure-ring').filter({hasText:'1/3'}).waitFor();
    assert.ok((await p.reload({waitUntil:'domcontentloaded'})).fromServiceWorker());
    await heading(p,'Мои занятия');
    await nav(p,'Имена');
    await nameCard(p);
    await p.locator('.azure-ring').filter({hasText:'1/3'}).waitFor();
    await part(p,'Корень');
    await click(p,'Прочитано');
    await part(p,'Практика');
    await click(p,'Отметить действие в жизни');
    await button(p,'Действие отмечено').waitFor();
    await click(p,'Прочитано');
    await click(p,'Далее');
    await heading(p,'Урок пройден');
    await screenshot(p,'Чтение сохранено без сети.png');
    assert.equal((await remote(readContext,key,'names')).completedCount,0);
    assert.equal((await remote(readContext,key,'quotes')).length,0);
    assert.ok((await p.reload({waitUntil:'domcontentloaded'})).fromServiceWorker());
    await heading(p,'Урок пройден');
    await readContext.setOffline(false);
    await heading(p,'Имя изучено');
    const read = await remote(readContext,key,'names/ar-rahman');
    assert.equal(read.completion.method,'reading');
    assert.equal(read.readCount,3);
    assert.ok(read.practiceCompletedAt);
    const quotes = await remote(readContext,key,'quotes');
    assert.equal(quotes.length,1);
    assert.equal(quotes[0].revisionId,read.revisionId);
    await nav(p,'Цитатник');
    await readContext.setOffline(true);
    await click(p,'Убрать из цитатника');
    await heading(p,'Пока пусто');
    assert.equal((await remote(readContext,key,'quotes')).length,1);
    const removal = p.waitForResponse(response=>response.url().endsWith('/saved') && response.request().method()==='DELETE');
    await readContext.setOffline(false);
    assert.equal((await removal).status(),204);
    assert.equal((await remote(readContext,key,'quotes')).length,0);
    assert.deepEqual(errors,[]);
    console.log('Passed: adult offline reload, reading 1/3 restored, citation anchoring and sync, practice, completion only after sync, and offline quote removal.');

    const audioContext = await browser.newContext({viewport:{width:390,height:844}});
    const a = await audioContext.newPage();
    const audioKey = await setup(a,process.env.BOOK_TEST_SECOND_LOGIN,process.env.BOOK_TEST_SECOND_PASSWORD,'Рустам');
    await audioContext.setOffline(true);
    await a.reload({waitUntil:'domcontentloaded'});
    await heading(a,'Карта имён');
    await nameCard(a);
    const audioResponse = a.waitForResponse(response=>response.url().includes('/media/lessons/'));
    await part(a,'Аудиоурок');
    const audio = a.locator('audio');
    assert.ok((await audioResponse).fromServiceWorker());
    await a.waitForFunction(()=>document.querySelector('audio')?.duration>150);
    await audio.evaluate(async item => {
      item.currentTime=item.duration-1;
      item.playbackRate=4;
      await item.play();
      if (!item.ended) await new Promise(resolve=>item.addEventListener('ended',resolve,{once:true}));
    });
    await click(a,'К карточке имени');
    assert.ok(await button(a,'Далее').isDisabled());
    await part(a,'Аудиоурок');
    await a.waitForFunction(()=>document.querySelector('audio')?.readyState>0);
    await audio.evaluate(async item=>{item.currentTime=0;item.playbackRate=12;await item.play();});
    await a.getByRole('status').filter({hasText:'Аудиоурок прослушан'}).waitFor({timeout:50_000});
    await click(a,'Далее');
    await heading(a,'Урок пройден');
    const before = await remote(audioContext,audioKey,'names/ar-rahman');
    assert.equal(before.audioProgress?.coveredMs ?? 0,0);
    const commands=[];
    let accepted;
    await a.route('**/audio-progress', async route=>{
      const req=route.request();
      commands.push({key:req.headers()['idempotency-key'],body:req.postDataJSON()});
      if (commands.length===1) {
        const response=await route.fetch();
        assert.equal(response.status(),200);
        accepted=await response.json();
        await route.abort();
      } else await route.continue();
    });
    const lost=a.waitForEvent('requestfailed',{predicate:req=>req.url().endsWith('/audio-progress')});
    await audioContext.setOffline(false);
    await lost;
    assert.ok(accepted.version>0);
    await heading(a,'Имя изучено');
    assert.deepEqual(commands[0],commands[1]);
    const after=await remote(audioContext,audioKey,'names/ar-rahman');
    assert.equal(after.completion.method,'audio');
    assert.equal(after.audioProgress.coveredMs,after.audioProgress.durationMs);
    assert.equal(after.readCount,0);
    assert.equal((await remote(audioContext,audioKey,'names')).completedCount,1);
    await screenshot(a,'Зачёт аудио после синхронизации.png');
    console.log('Passed: cached full audio, seek does not credit skipped parts, retry keeps original idempotency key and command, one audio completion.');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
