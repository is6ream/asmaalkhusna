const params = new URLSearchParams(location.search);
const themes = {
  paper: { name: 'Живая книга', world: 'Книга приключений', art: '01', slices: [[0, 469], [473, 500], [978, 558]], nodes: [[50, 67], [72, 39], [66, 19]] },
  garden: { name: 'Сад после дождя', world: 'Мой сад', art: '02', slices: [[0, 510], [513, 508], [1025, 511]], nodes: [[48, 69], [58, 44], [65, 26]] },
  mosaic: { name: 'Мозаичный двор', world: 'Мой двор', art: '03', slices: [[0, 509], [513, 508], [1025, 511]], nodes: [[48, 69], [65, 44], [74, 26]] },
};
const themeKey = Object.hasOwn(themes, params.get('theme')) ? params.get('theme') : 'paper';
const theme = themes[themeKey];
const current = params.get('screen');

const shapes = {
  book: '<path d="M12 6v14M3 5.5c4-1.6 6.7-1 9 1.4 2.3-2.4 5-3 9-1.4v13c-4-1.2-6.7-.7-9 1.5-2.3-2.2-5-2.7-9-1.5z"/>',
  audio: '<path d="M4 9v6h4l5 4V5L8 9zm12-1a6 6 0 0 1 0 8m2.8-11a10 10 0 0 1 0 14"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
  flower: '<path d="M12 21v-7m0 7c-.8-4-3.1-5.8-6.3-5.8m6.3 5.8c.8-4 3.1-5.8 6.3-5.8"/><path d="M12 7c1-3.4 4.7-3.9 5.7-1.2 1.2 3.3-2.2 5.7-5.7 8.3-3.5-2.6-6.9-5-5.7-8.3C7.3 3.1 11 3.6 12 7Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  drop: '<path d="M12 2.3c-3.1 5-7 8.3-7 12.2a7 7 0 0 0 14 0c0-3.9-3.9-7.2-7-12.2Z"/><path d="M8 14.5c0 1.5 1 2.8 2.5 3.3"/>',
  lock: '<rect x="6" y="10" width="12" height="10" rx="2.5"/><path d="M9 10V7a3 3 0 0 1 6 0v3m-3 4v2"/>',
  bag: '<rect x="6" y="9" width="12" height="12" rx="2"/><path d="M6 9h12m-9 0V6a3 3 0 0 1 6 0v3m-6 5h6"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke-linejoin="round"/>',
  apple: '<path d="M12 7c-5.8-4-9.2 1-8 5.5 1.3 4.7 3.2 7.5 5.4 7.5 1.1 0 1.9-.6 2.6-.6.7 0 1.5.6 2.6.6 2.2 0 4.1-2.8 5.4-7.5C21.2 8 17.8 3 12 7Zm0 0c0-3 1.1-4 3.5-4.5"/>',
  heart: '<path d="M12 20 4.4 12.5a4.7 4.7 0 0 1 6.7-6.7l.9.9.9-.9a4.7 4.7 0 0 1 6.7 6.7Z"/>',
  cat: '<path d="M5 11 4 4l5 3c2-.6 4-.6 6 0l5-3-1 7c2 6-.5 9-7 9s-9-3-7-9zM8 13h.1m7.9 0h.1M11 16h2"/>',
  bed: '<path d="M3 20v-9m18 9v-4a3 3 0 0 0-3-3h-7v5M3 18h18"/><rect x="6" y="11" width="4" height="4" rx="1.3"/>',
  down: '<path d="M12 4v15m-4-4 4 4 4-4"/>',
};

function icon(name, cls = '') {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
}
function url(screen) { return `?theme=${themeKey}&screen=${screen}`; }
function art(index, cls, description) {
  const [offset, height] = theme.slices[index];
  return `<div class="art ${cls}" role="img" aria-label="${description}" style="--ratio:${1024 / height};--offset:${offset / height * 100}%"><div class="picture"><img src="assets/art-${theme.art}.png" alt="" width="1024" height="1536"></div></div>`;
}
function header(label, left = 'map') {
  const start = left === 'book' ? `<span class="control mark">${icon('book')}</span>` : `<a class="control" href="${url(left)}" aria-label="Назад">${icon('back')}</a>`;
  return `<header>${start}<span>${label}</span><button class="control sound" type="button" aria-label="Озвучить экран">${icon('audio')}</button></header>`;
}
function map() {
  const landmarks = theme.nodes.map(([x, y], i) => {
    const style = `style="--x:${x}%;--y:${y}%"`;
    return i ? `<span class="pin locked" ${style} aria-label="Имя ${i + 1} закрыто">${icon('lock')}</span>` : `<a class="pin open" ${style} href="${url('lesson')}" aria-label="Открыть Ар-Рахман">${icon('flower')}</a>`;
  }).join('');
  return `${header('Книга имён', 'book')}
    <div class="map-title"><h1>${theme.world}</h1><p>Карта имён</p></div>
    <div class="map-scene">${art(0, 'map-art', 'Карта первого приключения')}${landmarks}</div>
    <div class="map-preview"><span class="stamp">${icon('flower')}</span><div><h2>Ар-Рахман</h2><p>Первое имя</p></div><a class="start" href="${url('lesson')}">Начать ${icon('arrow')}</a></div>
    <nav class="dock" aria-label="Детский режим"><span class="active">${icon('map')}Карта</span><span>${icon('bag')}Коллекция</span></nav>`;
}
function lesson() {
  return `${header('Карта имён')}
    <section class="nameplate">
      ${art(1, 'name-art', 'Спутник в игровом мире')}
      <div class="name-text"><span lang="ar" dir="rtl">الرَّحْمَٰنُ</span><h1>Ар-Рахман</h1><p>Милостивый</p></div>
      <button class="control pronounce" type="button" aria-label="Послушать имя">${icon('audio')}</button>
    </section>
    <p class="meaning">Аллах милостив ко всем. Он даёт нам дождь, тепло и еду.</p>
    <div class="games-title"><h2>Две игры</h2><span>0 из 2</span></div>
    <div class="games">
      <a class="game-tile first" href="${url('game')}"><span class="tile-icon">${icon('flower')}</span><span><strong>Помоги — прояви милость</strong><small>Найди пять благ</small></span><i>${icon('play')}</i></a>
      <div class="game-tile second"><span class="tile-icon">${icon('sun')}</span><span><strong>Спасибо, Ар-Рахман!</strong><small>Выбери, за что благодарен</small></span><i>${icon('play')}</i></div>
    </div>
    <footer class="lesson-footer"><button class="next" type="button" disabled><span>Далее ${icon('arrow')}</span><span class="segments"><i></i><i></i></span></button><p>Пройди обе игры</p></footer>`;
}
function game() {
  return `${header('Ар-Рахман', 'lesson')}
    <div class="game-status"><span>Найди пять благ</span><strong id="progress">0 из 5</strong></div>
    <section class="game-scene" id="scene">
      ${art(2, 'game-art', 'Дождевое облако над цветком')}
      <button class="drop-target" id="drop" aria-label="Напоить цветок" type="button"><span class="drop-object">${icon('drop')}</span></button>
      <span class="drop-trail" aria-hidden="true">${icon('down')}</span>
      <span class="destination" aria-hidden="true"></span>
    </section>
    <div class="game-instruction"><h1 id="instruction">Потяни каплю<br>к цветку</h1><span class="gesture">${icon('drop')}</span></div>
    <div class="finds" aria-label="Пять благ">${['drop', 'apple', 'heart', 'cat', 'bed'].map((name, i) => `<span class="find ${i === 0 ? 'current' : ''}">${icon(name)}</span>`).join('')}</div>`;
}

const app = document.querySelector('#app');
app.dataset.theme = themeKey;
app.dataset.screen = ['lesson', 'game'].includes(current) ? current : 'map';
app.innerHTML = app.dataset.screen === 'lesson' ? lesson() : app.dataset.screen === 'game' ? game() : map();
if (current === 'game') {
  const drop = document.querySelector('#drop');
  let start;
  function collect() {
    document.querySelector('#scene').classList.add('collected');
    document.querySelector('#instruction').textContent = 'Дождь поит растения!';
    document.querySelector('#progress').textContent = '1 из 5';
    document.querySelector('.find.current').classList.add('found');
  }
  drop.addEventListener('click', collect);
  drop.addEventListener('pointerdown', event => {
    start = event.clientY;
    drop.setPointerCapture(event.pointerId);
  });
  drop.addEventListener('pointermove', event => {
    if (start !== undefined) drop.style.setProperty('--shift', `${Math.min(96, Math.max(event.clientY - start, 0))}px`);
  });
  drop.addEventListener('pointerup', event => {
    if (start !== undefined && event.clientY - start > 20) collect();
    start = undefined;
    drop.style.removeProperty('--shift');
  });
}
