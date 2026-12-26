const icons = {
  back: '<path d="m15 6-6 6 6 6"/>', arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  audio: '<path d="M4 9v6h4l5 4V5L8 9zm12-1a6 6 0 0 1 0 8m2.8-11a10 10 0 0 1 0 14"/>',
  check: '<path d="m5 12 4 4L19 6"/>', lock: '<rect x="6" y="10" width="12" height="10" rx="2.5"/><path d="M9 10V7a3 3 0 0 1 6 0v3m-3 4v2"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
  drop: '<path d="M12 2c-2.8 4.7-7 8.3-7 12.5a7 7 0 0 0 14 0C19 10.3 14.8 6.7 12 2Z"/><path d="M8 14.5c0 1.5 1 2.8 2.5 3.3"/>',
  apple: '<path d="M12 7c-5.8-4-9.2 1-8 5.5 1.3 4.7 3.2 7.5 5.4 7.5 1.1 0 1.9-.6 2.6-.6.7 0 1.5.6 2.6.6 2.2 0 4.1-2.8 5.4-7.5C21.2 8 17.8 3 12 7Zm0 0c0-3 1.1-4 3.5-4.5"/>',
  hug: '<circle cx="7.8" cy="6.1" r="2.6"/><circle cx="17" cy="9" r="2.2"/><path d="M3 20v-3.5a4.8 4.8 0 0 1 9.5 0v3.5m.9 0v-2.1a3.6 3.6 0 0 1 7.2 0V20M7 15l7 2"/>',
  cat: '<path d="M5 11 4 4l5 3c2-.6 4-.6 6 0l5-3-1 7c2 6-.5 9-7 9s-9-3-7-9zM8 13h.1m7.9 0h.1M11 16h2"/>',
  bed: '<path d="M3 20v-9m18 9v-4a3 3 0 0 0-3-3h-7v5M3 18h18"/><rect x="6" y="11" width="4" height="4" rx="1.3"/>',
  bread: '<path d="M4 17c-2-7 2-11 8-11s10 4 8 11c-.4 1.5-1.6 2-3.1 2H7.1c-1.5 0-2.7-.5-3.1-2zM9 9l2 3m2-3 2 3"/>',
  scarf: '<path d="M9 3h7v10h-4v8H6v-8h3zm4 0v10m-7 3h6m-2 5v1m-4-1v1m6-9h4"/>',
  bowl: '<path d="M2.5 10c0 5 3.8 8.5 9.5 8.5s9.5-3.5 9.5-8.5m-15 10h11"/><ellipse cx="12" cy="10" rx="9.5" ry="3"/>',
  blanket: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M4 14h16m-12 5v2m4-2v2m4-2v2m-6-12 2-2 2 2-2 2z"/>',
  toy: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Zm0 9 8-4.5m-8 4.5L4 7.5m8 4.5v9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  heart: '<path d="M12 20 4.4 12.5a4.7 4.7 0 0 1 6.7-6.7l.9.9.9-.9a4.7 4.7 0 0 1 6.7 6.7Z"/>',
  cabinet: '<path d="M3 20V9l9-6 9 6v11Zm4-6h10m-5-5v11m-5-9h.1m9.9 0h.1M7 17h.1m9.9 0h.1"/>',
  down: '<path d="M12 4v15m-4-4 4 4 4-4"/>',
  rosette: '<path d="m12 2 3 4 5 .4.3 5L22 12l-3.8 2.9-.5 5-4.8.2L12 22l-3.1-3.8-4.8-.5-.4-4.8L2 12l3.8-3.1.4-4.8 4.8-.4z"/><circle cx="12" cy="12" r="3"/>',
};

const collections = {
  live: [
    ['drop', 'Дождь', 'Аллах посылает нам дождь.'], ['apple', 'Яблоко', 'Аллах даёт нам еду.'],
    ['hug', 'Объятия', 'Аллах даёт нам близких, которые заботятся о нас.'], ['cat', 'Кошка', 'О кошке и котятах можно позаботиться.'],
    ['bed', 'Кровать', 'В тёплой кровати можно отдохнуть.'],
  ],
  props: [
    ['drop', 'Дождь', 'Аллах посылает нам дождь.'], ['bread', 'Хлеб', 'Аллах даёт нам еду.'],
    ['scarf', 'Шарф', 'Тёплый шарф напоминает о заботе близких.'], ['bowl', 'Миска', 'Из чистой миски удобно напоить кошку.'],
    ['blanket', 'Одеяло', 'Под одеялом тепло и уютно.'],
  ],
};

const params = new URLSearchParams(location.search);
const theme = params.get('theme') === 'windows' ? 'windows' : 'rain';
const artStyle = params.get('art') === 'props' ? 'props' : 'live';
const rain = theme === 'rain';
const items = collections[artStyle];
const choices = [[artStyle === 'live' ? 'hug' : 'scarf', artStyle === 'live' ? 'Мама' : 'Близкие'], ['toy', 'Игрушка'], [artStyle === 'live' ? 'apple' : 'bread', 'Еда'], ['sun', 'Солнце']];
const app = document.querySelector('#app');
const arabic = 'الرَّحْمَٰنُ';
const meaning = 'Аллах милостив ко всем. Он даёт нам воду, еду и тепло.';
const reward = rain ? 'Плитка дождя' : 'Знак двора';
const state = { page: 'intro', seen: new Set(), choice: null, active: 0, feedback: '', finished: false };

function svg(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}
function art(panel, cls = '') {
  return `<div class="art ${panel} ${cls}" role="img" aria-label="${panel === 'upper' ? 'Двор Абрикосового сада' : rain ? 'Чаша для дождя' : 'Окошки во дворе'}"><div class="painting"><img src="assets/${theme}-${artStyle}.png" alt="" width="1024" height="1536" draggable="false"></div></div>`;
}
function go(label, target, icon = 'arrow', opts = '') {
  return `<button type="button" class="action" data-page="${target}" ${opts}><span>${label}</span>${svg(icon)}</button>`;
}
function header(label, previous = 'intro') {
  return `<header><button type="button" class="square" data-page="${previous}" aria-label="Назад">${svg(previous === 'map' ? 'map' : 'back')}</button><strong>${label}</strong><button type="button" class="square speak" data-say aria-label="Послушать">${svg('audio')}</button></header>`;
}
function pill(text) { return `<span class="pill">${text}</span>`; }
function segments(count, total) {
  return `<div class="segments" aria-label="${count} из ${total}">${Array.from({ length: total }, (_, index) => `<i${index < count ? ' class="full"' : ''}></i>`).join('')}</div>`;
}
function menu() {
  const first = state.seen.size === items.length;
  const second = state.choice !== null;
  const tasks = [
    ['find', rain ? 'drop' : 'cabinet', 'Помоги — прояви милость', rain ? 'Найди пять благ во дворе' : 'Открой пять окошек', first, false],
    ['thanks', 'sun', 'Спасибо, Ар-Рахман!', first ? 'Выбери, за что благодарен' : 'После первой игры', second, !first],
  ];
  return `${header('Абрикосовый сад', 'map')}
    <section class="intro-hero">${art('upper')}${pill('Уровень 1')}</section>
    <section class="nameplate"><span lang="ar" dir="rtl">${arabic}</span><div><h1>Ар-Рахман</h1><p>Милостивый</p></div><button type="button" class="name-sound square" data-name aria-label="Произношение имени">${svg('audio')}</button></section>
    <p class="meaning">${meaning}</p>
    <div class="section-title"><h2>Две игры</h2>${pill(`${Number(first) + Number(second)} из 2`)}</div>
    <div class="tasks">${tasks.map(([target, symbol, title, caption, done, locked]) => `<button type="button" data-page="${target}" class="task ${done ? 'done' : ''}" ${locked ? 'disabled' : ''}><span class="item-icon">${svg(symbol)}</span><span class="task-text"><b>${title}</b><small>${caption}</small></span><i>${svg(done ? 'check' : locked ? 'lock' : 'arrow')}</i></button>`).join('')}</div>
    <footer>${go('Далее', 'result', 'arrow', first && second ? '' : 'disabled')}${segments(Number(first) + Number(second), 2)}</footer>`;
}
function search() {
  const completed = state.seen.size === items.length;
  const [symbol, label] = items[state.active];
  const tip = completed ? 'Ты нашёл все блага!' : rain ? state.active === 0 ? 'Потяни каплю в чашу' : `Нажми «${label}»` : 'Открой любое окошко';
  const options = items.map(([name, text], idx) => {
    const found = state.seen.has(idx);
    return `<button type="button" class="find-item ${found ? 'found' : ''} ${rain && state.active === idx && !found ? 'current' : ''}" data-find="${idx}" ${found ? 'aria-pressed="true"' : 'aria-pressed="false"'}><i>${svg(found ? 'check' : rain ? name : 'cabinet')}</i><span>${rain || found ? text : idx + 1}</span></button>`;
  }).join('');
  const stage = rain ? `<section class="rain-scene">${art('lower')}${completed ? '' : `<button type="button" class="drag ${state.active === 0 ? 'water' : ''}" data-find="${state.active}" aria-label="${label}">${svg(symbol)}</button>${state.active === 0 ? `<span class="down" aria-hidden="true">${svg('down')}</span><span class="water-target" aria-hidden="true"></span>` : ''}`}</section>` : `<section class="windows-scene">${art(state.seen.size ? 'lower' : 'upper')}</section>`;
  return `${header('Ар-Рахман')}
    <section class="game-heading"><div class="section-title"><p>Игра 1 из 2</p>${pill(`${state.seen.size} из 5`)}</div><h1>${rain ? 'Найди пять благ' : 'Пять окошек'}</h1></section>
    ${stage}<section class="play-tip"><h2>${tip}</h2>${state.feedback ? `<p role="status">${state.feedback}</p>` : ''}</section>
    <div class="find-items">${options}</div>
    ${completed ? `<footer>${go('К благодарности', 'thanks')}</footer>` : ''}`;
}
function gratitude() {
  const options = choices.map(([symbol, text], index) => `<button type="button" class="choice p${index} ${state.choice === index ? 'chosen' : ''}" data-choice="${index}" aria-pressed="${state.choice === index}"><span class="choice-icon">${svg(symbol)}</span><b>${text}</b>${state.choice === index ? `<span class="chosen-mark">${svg('check')}</span>` : ''}</button>`).join('');
  return `${header('Ар-Рахман')}
    <section class="thanks-hero">${art('upper')}${pill('Игра 2 из 2')}</section>
    <section class="thanks-heading"><h1>За что скажешь спасибо?</h1><p>Выбери одну картинку.</p></section>
    <div class="choices">${options}</div>
    <footer class="thanks-footer">${state.choice === null ? '<p>После выбора можешь сказать спасибо вслух.</p>' : '<p role="status">Спасибо, Ар-Рахман!</p>'}${go('Далее', 'intro', 'arrow', state.choice === null ? 'disabled' : '')}</footer>`;
}
function gardenMap() {
  return `${header('Карта имён')}
    <section class="intro-hero">${art('upper')}</section><section class="parentless"><h1>Абрикосовый сад</h1><p>Локация 1 из 11</p></section>
    <button type="button" class="task" data-page="intro"><span class="item-icon">1</span><span class="task-text"><b>Ар-Рахман</b><small>${state.finished ? 'Уровень пройден · можно повторить' : 'Уровень доступен'}</small></span><i>${svg(state.finished ? 'check' : 'arrow')}</i></button>
    <div class="next-levels">${[2, 3, 4, 5, 6, 7, 8, 9].map(level => `<span>${level}${svg('lock')}</span>`).join('')}</div>`;
}
function finish() {
  return `${header('Абрикосовый сад', 'map')}
    <section class="result-hero">${art('upper')}${pill('Уровень 1 пройден')}<div class="medal"><div class="medal-tile">${svg(rain ? 'drop' : 'rosette')}</div></div></section>
    <div class="result-title"><h1>Ар-Рахман изучен!</h1><p>В коллекции появилась награда.</p></div>
    <div class="reward"><span class="reward-symbol">${svg(rain ? 'drop' : 'cabinet')}</span><div><strong>${reward}</strong><small>За первый уровень</small></div></div>
    <div class="checks"><span>${svg('check')} Пять благ</span><span>${svg('check')} Благодарность</span></div>
    <footer>${go('К карте', 'map', 'map')}<p>1 из 9 уровней сада пройден</p></footer>`;
}

function render() {
  app.dataset.theme = theme;
  app.dataset.art = artStyle;
  app.dataset.page = state.page;
  const pages = { intro: menu, find: search, thanks: gratitude, result: finish, map: gardenMap };
  app.innerHTML = pages[state.page]();
  const drag = app.querySelector('.drag.water');
  if (drag) {
    let start = null;
    drag.addEventListener('pointerdown', event => { start = event.clientY; drag.setPointerCapture(event.pointerId); });
    drag.addEventListener('pointermove', event => {
      if (start !== null) drag.style.setProperty('--shift', `${Math.min(126, Math.max(event.clientY - start, 0))}px`);
    });
    drag.addEventListener('pointerup', event => {
      if (start !== null && event.clientY - start > 20) collect(0);
      start = null;
      drag.style.removeProperty('--shift');
    });
  }
}
function say(text, language = 'ru-RU') {
  if (!('speechSynthesis' in window)) return;
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = language;
  speechSynthesis.cancel();
  speechSynthesis.speak(speech);
}
function collect(index) {
  state.seen.add(index);
  state.feedback = items[index][2];
  state.active = items.findIndex((_, idx) => !state.seen.has(idx));
  if (state.active < 0) state.active = index;
  render();
}
app.addEventListener('click', event => {
  const button = event.target.closest('button:not(:disabled)');
  if (!button) return;
  if (button.dataset.page) {
    state.page = button.dataset.page;
    if (state.page === 'result') state.finished = true;
    render();
  } else if (button.dataset.find !== undefined) collect(Number(button.dataset.find));
  else if (button.dataset.choice !== undefined) { state.choice = Number(button.dataset.choice); render(); }
  else if (button.hasAttribute('data-name')) say(arabic, 'ar');
  else if (button.hasAttribute('data-say')) {
    const prompts = { intro: meaning, find: state.feedback || (rain ? 'Потяни каплю в чашу или нажми на неё.' : 'Открой любое окошко.'), thanks: 'Выбери, за что сегодня хочешь сказать спасибо.', result: 'Имя Ар-Рахман изучено. Награда в коллекции.', map: 'Абрикосовый сад. Уровень один.' };
    say(prompts[state.page]);
  }
});
render();
