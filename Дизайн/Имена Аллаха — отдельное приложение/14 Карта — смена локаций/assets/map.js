const concepts = {
  trail: {
    worlds: ['Абрикосовый сад', 'Ледяная переправа'],
    images: ['trail-garden', 'trail-ice'],
    enter: 'Перейти на переправу',
    title: 'Путь открыт!',
  },
  book: {
    worlds: ['Двор фонарей', 'Морская обсерватория'],
    images: ['book-lantern', 'book-sea'],
    enter: 'Перелистнуть',
    title: 'Новая глава!',
  },
};

const tracks = [
  {
    nodes: [[49, 92], [51, 83], [34, 76], [17, 68], [40, 62], [65, 57], [39, 50], [24, 45], [53, 33]],
    waypoints: [[49, 92], [51, 83], [45, 80], [34, 76], [20, 72], [17, 68], [24, 65], [40, 62], [60, 60], [65, 57], [55, 55], [39, 50], [24, 47], [24, 45], [41, 42], [64, 40], [66, 37], [53, 33]],
  },
  {
    nodes: [[44, 91], [59, 81], [53, 71], [36, 61], [47, 55], [76, 49], [68, 42], [60, 35], [55, 27]],
    waypoints: [[44, 91], [59, 81], [61, 76], [53, 71], [40, 68], [36, 61], [47, 55], [66, 53], [76, 49], [68, 42], [55, 39], [60, 35], [71, 33], [67, 29], [55, 27]],
  },
];

const symbols = {
  book: '<path d="M12 6v14m-9-14c4-1.6 6.7-1 9 1.4 2.3-2.4 5-3 9-1.4v13c-4-1.2-6.7-.7-9 1.5-2.3-2.2-5-2.7-9-1.5z"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="6" y="10" width="12" height="10" rx="2.5"/><path d="M9 10V7a3 3 0 0 1 6 0v3m-3 4v2"/>',
  arch: '<path d="M4 20h16M6 20v-9c0-3.1 3.4-5.7 6-8 2.6 2.3 6 4.9 6 8v9M9 20v-7c0-1.6 1.4-3 3-4 1.6 1 3 2.4 3 4v7"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[name]}</svg>`;
}

const namesPerWorld = 9;
const countWorlds = 99 / namesPerWorld;
const params = new URLSearchParams(location.search);
const key = params.get('concept') === 'book' ? 'book' : 'trail';
const concept = concepts[key];
const allowed = ['first', 'level', 'transition', 'second', 'next-level', 'completed'];
function readStep() {
  const step = location.hash.slice(1) || params.get('step');
  return allowed.includes(step) ? step : 'first';
}
let state = readStep();
const app = document.querySelector('#map');

function art(world, className = '') {
  return `<img class="scenery ${className}" src="assets/${concept.images[world]}.png" alt="${concept.worlds[world]}" draggable="false">`;
}

function action(label, step, symbol = 'arrow') {
  return `<button type="button" class="action" data-step="${step}"><span>${label}</span>${icon(symbol)}</button>`;
}

function headerFor(world, transition = false) {
  const canGoBack = world === 1 || transition;
  const goBack = 'completed';
  const lead = canGoBack
    ? `<button type="button" class="brand" data-step="${goBack}" aria-label="Назад">${icon('back')}</button>`
    : `<span class="brand">${icon(key === 'book' ? 'book' : 'map')}</span>`;
  return `<header>${lead}<strong>Карта имён</strong><span class="world-count">${world + 1} из ${countWorlds}</span></header>`;
}

function marker(index, world, completed, tray = false) {
  const level = index + world * namesPerWorld + 1;
  const status = index < completed ? 'done' : index === completed ? 'current' : 'locked';
  const badge = status === 'done' ? icon('check') : status === 'locked' ? icon('lock') : '';
  const layout = tray ? `grid-area: ${3 - Math.floor(index / 3)} / ${Math.floor(index / 3) % 2 ? 3 - index % 3 : 1 + index % 3}` : `left:${tracks[world].nodes[index][0]}%;top:${tracks[world].nodes[index][1]}%`;
  const attr = `class="node ${status}" style="${layout}" data-level="${level}" aria-label="Уровень ${level}. ${{done: 'Изучено', current: 'Доступно', locked: 'Закрыто'}[status]}"`;
  const content = `<span>${level}</span>${badge ? `<i>${badge}</i>` : ''}`;
  if (status === 'current') return `<button type="button" ${attr} data-step="${world ? 'next-level' : 'level'}">${content}</button>`;
  return `<span ${attr}>${content}</span>`;
}

function points(world, completed, tray) {
  return Array.from({ length: namesPerWorld }, (_, index) => marker(index, world, completed, tray)).join('');
}

function meter(completed) {
  return `<div class="meter" aria-label="${completed} из 9 уровней пройдено">${Array.from({ length: namesPerWorld }, (_, index) => `<i${index < completed ? ' class="filled"' : ''}></i>`).join('')}</div>`;
}

function trail(world, completed) {
  return `<h1 class="world-name">${concept.worlds[world]}</h1><section class="trail" aria-label="Уровни ${world * namesPerWorld + 1}–${(world + 1) * namesPerWorld}">${art(world)}<canvas aria-hidden="true"></canvas>${points(world, completed, false)}</section>`;
}

function chapter(world, completed) {
  return `<section class="chapter"><figure>${art(world)}<figcaption>Глава ${world + 1} · Уровни ${world * namesPerWorld + 1}–${(world + 1) * namesPerWorld}</figcaption></figure><h1>${concept.worlds[world]}</h1><div class="page-trail" aria-label="Уровни главы"><span class="trail-line row-one"></span><span class="trail-line row-two"></span><span class="trail-line row-three"></span><span class="trail-line bend-one"></span><span class="trail-line bend-two"></span>${points(world, completed, true)}</div></section>`;
}

function mapPage(world, completed) {
  const headline = completed === 9 ? 'Локация пройдена' : world ? 'Уровень 10 открыт' : 'Уровень 9';
  const label = completed === 9 ? concept.enter : `Открыть уровень ${world ? 10 : 9}`;
  const step = completed === 9 ? 'second' : world ? 'next-level' : 'level';
  const location = key === 'trail' ? trail(world, completed) : chapter(world, completed);
  return `${headerFor(world)}${location}<section class="summary"><div class="summary-line"><h2>${headline}</h2><span>${completed} из 9</span></div>${meter(completed)}${action(label, step)}</section>`;
}

function transitionPage() {
  const depiction = key === 'trail' ? `<div class="transition-art">${art(1)}</div>` : `<div class="book-transition" aria-label="Разворот книги"><div>${art(0)}<span class="stamp">${icon('check')}</span></div><div>${art(1)}</div></div>`;
  return `${headerFor(0, true)}<div class="transition-copy"><span class="completion">${icon('check')} 9 из 9 пройдено</span><h1>${concept.title}</h1></div>${depiction}<section class="arrival"><span class="arrival-icon">${icon(key === 'trail' ? 'arch' : 'book')}</span><div><p>Уровни 10–18</p><h2>${concept.worlds[1]}</h2></div></section><div class="open-world">${action(concept.enter, 'second', key === 'trail' ? 'arrow' : 'book')}</div>`;
}

function drawRoute(world) {
  const canvas = app.querySelector('canvas');
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);
  const points = tracks[world].waypoints.map(([x, y]) => [x * width / 100, y * height / 100]);
  const place = () => {
    context.beginPath();
    context.moveTo(...points[0]);
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i];
      const [nextX, nextY] = points[i + 1];
      context.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
    }
    context.lineTo(...points.at(-1));
  };
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.setLineDash([4, 8]);
  place();
  context.strokeStyle = world ? '#24466680' : '#76501e87';
  context.lineWidth = 6;
  context.stroke();
  place();
  context.strokeStyle = world ? '#dff6ff' : '#fff3ba';
  context.lineWidth = 3;
  context.stroke();
}

function render(focus = false) {
  const world = state === 'second' || state === 'next-level' ? 1 : 0;
  const completed = state === 'completed' ? namesPerWorld : world ? 0 : namesPerWorld - 1;
  app.dataset.concept = key;
  app.dataset.state = state;
  app.dataset.world = world === 1 || state === 'transition' ? 'next' : 'first';
  app.innerHTML = state === 'transition' ? transitionPage() : mapPage(world, completed);
  if (key === 'trail' && state !== 'transition') drawRoute(world);
  if (state === 'level' || state === 'next-level') {
    const goBack = world === 1 ? 'second' : 'first';
    const intro = world ? `Первая точка локации «${concept.worlds[1]}».` : 'Заверши уровень в демо, чтобы увидеть следующую локацию.';
    app.insertAdjacentHTML('beforeend', `<dialog class="try-level"><h2>Уровень ${world ? 10 : 9}</h2><p>${intro}</p>${world ? '' : action('Завершить в демо', 'transition', 'check')}<button type="button" class="dismiss" data-step="${goBack}">Назад к карте</button></dialog>`);
    const dialog = app.querySelector('dialog');
    dialog.addEventListener('cancel', event => { event.preventDefault(); go(goBack); });
    dialog.showModal();
  } else if (focus) app.querySelector('.summary .action, .open-world .action')?.focus();
}

function go(step) {
  state = step;
  history.pushState({ step }, '', `#${step}`);
  render(true);
}

app.addEventListener('click', event => {
  const button = event.target.closest('button[data-step]');
  if (button) go(button.dataset.step);
});
window.addEventListener('popstate', () => {
  state = readStep();
  render();
});
window.addEventListener('resize', () => {
  if (app.querySelector('canvas')) drawRoute(state === 'second' || state === 'next-level' ? 1 : 0);
});
render();
