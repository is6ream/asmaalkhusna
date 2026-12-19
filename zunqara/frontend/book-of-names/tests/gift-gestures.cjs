const assert = require('node:assert/strict');

const sessions = new WeakMap();
function touchscreen(page) {
  if (!sessions.has(page)) sessions.set(page,page.context().newCDPSession(page));
  return sessions.get(page);
}

async function playGift(page, name, { touch = false, miss = false, cancel = false, keyboard = false, photo } = {}) {
  const board = page.locator('.play-board');
  const source = board.getByRole('button', {name, exact:true});
  const target = board.locator('.play-target');
  await source.scrollIntoViewIfNeeded();
  if (keyboard) {
    await source.focus();
    await page.keyboard.press('Enter');
    await target.evaluate(el => new Promise(resolve => requestAnimationFrame(resolve)));
    assert.equal(await target.evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Enter');
    return;
  }
  const stage = await board.boundingBox();
  const box = await source.boundingBox();
  const dest = await target.boundingBox();
  const start = { x: box.x + box.width/2, y: box.y + box.height/2 };
  const end = miss || cancel ? { x: stage.x+stage.width*.91, y: stage.y+stage.height*.09 } :
    { x: dest.x+dest.width/2, y: dest.y+dest.height/2 };
  const finger = touch ? await touchscreen(page) : null;
  const move = (type,p) => finger.send('Input.dispatchTouchEvent', {
    type, touchPoints:p ? [{x:p.x,y:p.y,id:1,radiusX:3,radiusY:3}] : [],
  });
  if (finger) await move('touchStart',start);
  else { await page.mouse.move(start.x,start.y); await page.mouse.down(); }
  await page.locator('.play-board[data-selected="true"]').waitFor();
  assert.match(await source.locator('img').evaluate(im => getComputedStyle(im).filter), /255, 255, 255/);
  for (let i=1;i<=5;i++) {
    const point = {x:start.x+(end.x-start.x)*i/5, y:start.y+(end.y-start.y)*i/5};
    if (finger) await move('touchMove',point); else await page.mouse.move(point.x,point.y);
  }
  const moved = await source.boundingBox();
  assert.ok(Math.abs(moved.x-box.x) + Math.abs(moved.y-box.y) + Math.abs(moved.height-box.height) > 5);
  if (!miss && !cancel) {
    await page.locator('.play-board[data-near="true"]').waitFor();
    if (photo) await page.screenshot({path:photo});
  }
  if (finger) await move(cancel ? 'touchCancel' : 'touchEnd');
  else await page.mouse.up();
  if (miss || cancel) {
    await page.locator('.play-board[data-selected="false"][data-placed="false"]').waitFor();
    const restored = await source.boundingBox();
    assert.ok(Math.abs(restored.x-box.x)<1 && Math.abs(restored.y-box.y)<1);
  }
}
module.exports = { playGift, touchscreen };
