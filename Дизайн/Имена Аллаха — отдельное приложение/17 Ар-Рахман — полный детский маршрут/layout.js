const Kids = (() => {
  const width = 390;
  const height = 844;
  const themes = {
    paper: { title: 'Живая книга', world: 'Книга приключений', page: '#f9f0e2', ink: '#3e2852', muted: '#694d75', panel: '#fff9eb', edge: '#e5cdb6', soft: '#efe0f1', first: '#ead9f2', second: '#fce4c5', primary: '#753b87', onPrimary: '#ffffff', mark: '#753b87', wash: '#f3e5f4' },
    garden: { title: 'Сад после дождя', world: 'Мой сад', page: '#f4f4e3', ink: '#223b27', muted: '#4a6047', panel: '#fffdf1', edge: '#e1e4c6', soft: '#e4eed0', first: '#e2edca', second: '#ffebc4', primary: '#f7c24f', onPrimary: '#2e3017', mark: '#36573b', wash: '#fff4d8' },
  };
  const labels = {
    map: 'Карта имён', lesson: 'Карточка имени', game: 'Сцена с каплей', found: 'Первое благо найдено',
  };
  const visibility = { on: 'С людьми и животными', off: 'Без людей и животных' };
  const settingsFor = ['map', 'lesson', 'game', 'found'];
  const icons = {
    book: '<path d="M12 6v14M3 5.5c4-1.6 6.7-1 9 1.4 2.3-2.4 5-3 9-1.4v13c-4-1.2-6.7-.7-9 1.5-2.3-2.2-5-2.7-9-1.5z"/>',
    audio: '<path d="M4 9v6h4l5 4V5L8 9zm12-1a6 6 0 0 1 0 8m2.8-11a10 10 0 0 1 0 14"/>',
    arrow: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
    flower: '<path d="M12 21v-7m0 7c-.8-4-3.1-5.8-6.3-5.8m6.3 5.8c.8-4 3.1-5.8 6.3-5.8"/><path d="M12 7c1-3.4 4.7-3.9 5.7-1.2 1.2 3.3-2.2 5.7-5.7 8.3-3.5-2.6-6.9-5-5.7-8.3C7.3 3.1 11 3.6 12 7Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
    drop: '<path d="M12 2.3c-3.1 5-7 8.3-7 12.2a7 7 0 0 0 14 0c0-3.9-3.9-7.2-7-12.2Z"/><path d="M8 14.5c0 1.5 1 2.8 2.5 3.3"/>',
    water: '<path d="M12 1.8C9.4 6.1 3.5 11 3.5 15.4A8.5 8.5 0 0 0 12 23a8.5 8.5 0 0 0 8.5-7.6C20.5 11 14.6 6.1 12 1.8Z" fill="#1487da" stroke="#fff9e4" stroke-width="1.2"/><path d="M12 4.5c-1.6 3.4-6.2 7.1-6.2 10.7a6.2 6.2 0 0 0 12.4 0c0-3.6-4.6-7.3-6.2-10.7Z" fill="#3baef3" stroke="#8be0ff" stroke-width=".55"/><path d="M8.2 13.4c-.5.9-.5 2 .3 2.8m2.8-7.5-2 2.5" stroke="#fff" stroke-width="1.15"/>',
    lock: '<rect x="6" y="10" width="12" height="10" rx="2.5"/><path d="M9 10V7a3 3 0 0 1 6 0v3m-3 4v2"/>',
    bag: '<rect x="6" y="9" width="12" height="12" rx="2"/><path d="M6 9h12m-9 0V6a3 3 0 0 1 6 0v3m-6 5h6"/>',
    toy: '<path d="m12 4 2.2 4.5-2.2 3.8-2.2-3.8zM9.8 8.5c-3.7.7-6.3 2.4-6.3 4.6 0 2.5 3.8 4.9 8.5 4.9s8.5-2.4 8.5-4.9c0-2.2-2.6-3.9-6.3-4.6M12 18v2.5M4.6 14.8c4.2-1.6 10.6-1.6 14.8 0"/>',
    play: '<path d="M9 6v12l9-6z" fill="currentColor"/>',
    apple: '<path d="M12 7c-5.8-4-9.2 1-8 5.5 1.3 4.7 3.2 7.5 5.4 7.5 1.1 0 1.9-.6 2.6-.6.7 0 1.5.6 2.6.6 2.2 0 4.1-2.8 5.4-7.5C21.2 8 17.8 3 12 7Zm0 0c0-3 1.1-4 3.5-4.5"/>',
    heart: '<path d="M12 20 4.4 12.5a4.7 4.7 0 0 1 6.7-6.7l.9.9.9-.9a4.7 4.7 0 0 1 6.7 6.7Z"/>',
    cat: '<path d="M5 11 4 4l5 3c2-.6 4-.6 6 0l5-3-1 7c2 6-.5 9-7 9s-9-3-7-9zM8 13h.1m7.9 0h.1M11 16h2"/>',
    bowl: '<path d="M3 11h18a7.5 7.5 0 0 1-7.5 7h-3A7.5 7.5 0 0 1 3 11ZM8 20h8M6 8a9 2 0 0 1 12 0"/>',
    bed: '<path d="M3 20v-9m18 9v-4a3 3 0 0 0-3-3h-7v5M3 18h18"/><rect x="6" y="11" width="4" height="4" rx="1.3"/>',
    down: '<path d="M12 4v15m-4-4 4 4 4-4"/>',
    settings: '<path d="M4 7h4m4 0h8M4 17h8m4 0h4"/><circle cx="10" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    picture: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="m4 17 5-4 3 3 4-5 5 5"/>',
  };
  function svg(name, color) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" color="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
  }
  function make(theme, view, screen) {
    const t = themes[theme];
    const paper = theme === 'paper';
    const on = view === 'on';
    const from = screen.startsWith('settings-') ? screen.slice(9) : null;
    const nodes = [];
    const add = (kind, name, x, y, w, h, extra) => nodes.push({ kind, name, x, y, w, h, ...extra });
    const rect = (name, x, y, w, h, fill, r = 0, border, shadow) =>
      add('rect', name, x, y, w, h, { fill, r, border, shadow });
    const txt = (value, x, y, w, h, size, opts = {}) =>
      add('text', value, x, y, w, h, { value, size, color: t.ink, weight: 600, ...opts });
    const ico = (name, x, y, size, color = t.ink) => add('icon', name, x, y, size, size, { color });
    const img = (asset, x, y, w, h, r = 0, focus = 0.5, corners) => add('art', asset, x, y, w, h, { asset, r, focus, corners });
    const shade = (x, y, w, h, fill, r) => add('shade', 'Подложка текста', x, y, w, h, { fill, r });
    const hit = (name, x, y, w, h, to, audio, drag) => add('hit', name, x, y, w, h, { to, audio, drag });
    const key = (next, newView = view, newTheme = theme) => `${newTheme}/${newView}/${next}`;
    const control = (name, icon, x, y, { to, audio, mark = false } = {}) => {
      rect(name, x, y, 44, 44, mark ? t.mark : t.panel, paper ? 22 : 15, mark ? t.mark : t.edge, !mark);
      ico(icon, x + 12, y + 12, 20, mark ? '#fffdf5' : t.ink);
      if (to || audio) hit(name, x, y, 44, 44, to, audio);
    };
    const button = (title, x, y, w, h, to, { soft = false, size = 15, icon = 'arrow' } = {}) => {
      const ink = soft ? t.muted : t.onPrimary;
      rect(title, x, y, w, h, soft ? t.soft : t.primary, 15);
      txt(title, x + 6, y, w - 24, h, size, { align: 'center', color: ink, weight: 800 });
      if (icon) ico(icon, x + w - 26, y + (h - 17) / 2, 17, ink);
      if (to) hit(title, x, y, w, h, to);
    };
    const header = (title, back, audio) => {
      control(back ? 'Назад' : 'Книга имён', back ? 'back' : 'book', 18, 19, { to: back, mark: !back });
      txt(title, 72, 19, from ? 246 : 184, 44, 17, { align: 'center', weight: 800 });
      if (from) return;
      control('Настройки', 'settings', 278, 19, { to: key(`settings-${screen}`) });
      control('Озвучить', 'audio', 328, 19, { audio });
    };
    const asset = screenName => `${theme}-${view}-${screenName}`;
    if (paper) {
      rect('Край страницы', 7, 7, 376, 830, null, 25, '#dfc3aa');
      rect('Внутренний край', 10, 10, 370, 824, null, 23, '#fff5e3');
    }

    if (from) {
      header('Настройки', key(from));
      txt('Оформление', 22, 87, 346, 50, paper ? 36 : 32, { weight: 800, serif: paper });
      txt('Тема', 22, 163, 346, 26, 19, { weight: 800 });
      Object.entries(themes).forEach(([name, choice], i) => {
        const x = 20 + i * 178;
        const active = name === theme;
        rect(choice.title, x, 203, 172, 117, t.panel, 16, active ? t.mark : t.edge);
        img(`${name}-${view}-map`, x + 5, 208, 162, 68, 11);
        txt(choice.title, x + 11, 280, 145, 34, 13, { weight: 750 });
        if (active) {
          rect('Выбранная тема', x + 137, 215, 23, 23, t.mark, 12);
          ico('check', x + 142, 220, 13, '#ffffff');
        }
        if (!active) hit(choice.title, x, 203, 172, 117, key(screen, view, name));
      });
      txt('Иллюстрации', 22, 352, 346, 28, 19, { weight: 800 });
      rect('Люди и животные', 20, 393, 350, 123, t.panel, 19, t.edge);
      rect('Значок иллюстраций', 34, 410, 42, 42, t.first, 13);
      ico('picture', 44, 420, 22);
      txt('Показывать людей\nи животных', 85, 405, 201, 49, 16, { weight: 800, leading: 19 });
      txt('По умолчанию включено', 85, 464, 230, 22, 12, { color: t.muted, weight: 550 });
      rect('Переключатель', 298, 418, 55, 28, on ? t.mark : '#8a8182', 14);
      rect('Положение переключателя', on ? 325 : 301, 421, 22, 22, '#ffffff', 11);
      hit(on ? 'Выключить показ людей и животных' : 'Включить показ людей и животных', 291, 410, 69, 44, key(screen, on ? 'off' : 'on'));
      txt('Если выключить, их заменят предметы.\nПройденные задания сохранятся.', 24, 536, 342, 45, 14, { color: t.muted, weight: 550, leading: 21 });
      img(asset('lesson'), 20, 608, 350, 117, 18, .72);
      button(from === 'map' ? 'Вернуться на карту' : 'Вернуться к уроку', 20, 766, 350, 52, key(from), { icon: null });
      return nodes;
    }

    if (screen === 'map') {
      if (paper) {
        txt('Книга\nприключений', 30, 95, 330, 80, 36, { serif: true, weight: 800, align: 'center', leading: 34 });
        txt('Карта имён', 50, 173, 290, 26, 16, { align: 'center', color: t.muted });
        rect('Корешок книги', 18, 219, 354, 406, '#b48bc4', 24);
        rect('Бумажные страницы', 18, 213, 354, 407, '#fadab3', 24);
        img(asset('map'), 22, 218, 346, 395, 22, .45);
      } else {
        img(asset('map'), 0, 80, 390, 623, 0, .50);
        rect('Плашка карты', 21, 95, 172, 81, t.panel, 18, null, true);
        txt(t.world, 36, 104, 151, 34, 32, { weight: 850 });
        txt('Карта имён', 36, 139, 151, 24, 14, { color: t.muted });
      }
      const pins = paper ? [[195, 484], [272, 378], [250, 300]] : [[188, 512], [227, 355], [254, 254]];
      pins.forEach(([x, y], i) => {
        if (i) {
          rect(`Закрытая точка ${i + 1}`, x - 19, y - 19, 38, 38, t.panel, 20, t.edge, true);
          ico('lock', x - 9, y - 9, 18, t.muted);
        } else {
          rect('Открытая точка · обводка', x - 32, y - 32, 64, 64, '#fffaee', 32, t.edge, true);
          rect('Открытая точка', x - 27, y - 27, 54, 54, t.primary, 27);
          ico('flower', x - 14, y - 14, 28, t.onPrimary);
          hit('Открыть Ар-Рахман', x - 34, y - 34, 68, 68, key('lesson'));
        }
      });
      header('Книга имён', null, 'Открой первое имя. Ар-Рахман.');
      rect('Первое имя', 18, 641, 354, 82, t.panel, 21, t.edge, !paper);
      rect('Значок имени', 30, 659, 45, 45, t.first, 13);
      ico('flower', 42, 671, 21);
      txt('Ар-Рахман', 87, 653, 160, 30, 19, { weight: 800 });
      txt('Первое имя', 87, 682, 160, 20, 12, { color: t.muted });
      button('Начать', 271, 659, 87, 45, key('lesson'), { size: 13 });
      rect('Навигация карты', 18, 762, 354, 62, t.panel, 19, t.edge);
      rect('Выбранная карта', 25, 769, 168, 48, t.soft, 14);
      ico('map', 78, 783, 20);
      txt('Карта', 105, 770, 80, 46, 14, { weight: 750 });
      ico('bag', 226, 783, 20, t.muted);
      txt('Коллекция', 252, 770, 105, 46, 13, { color: t.muted });
    } else if (screen === 'lesson') {
      header('Карта имён', key('map'), 'Аллах милостив ко всем. Он даёт нам дождь, тепло и еду.');
      img(asset('lesson'), 18, 88, 354, 318, 24, paper ? .69 : .86);
      shade(18, 88, 354, 318, t.wash, 24);
      txt('الرَّحْمَٰنُ', 36, 143, 180, 62, 54, { arabic: true, weight: 400 });
      txt('Ар-Рахман', 36, 207, 212, 41, 32, { serif: paper, weight: 850 });
      txt('Милостивый', 37, 247, 200, 19, 15, { weight: 750 });
      control('Послушать имя', 'audio', 314, 101, { audio: 'الرَّحْمَٰنُ' });
      txt('Аллах милостив ко всем. Он даёт нам дождь,\nтепло и еду.', 22, 418, 346, 42, 15, { weight: 630, leading: 20 });
      txt('Две игры', 22, 472, 175, 26, 19, { weight: 800 });
      txt('0 из 2', 301, 472, 67, 26, 13, { weight: 750, align: 'right', color: t.muted });
      [['Помоги — прояви милость', 'Найди пять благ', 'flower', t.first, key('game')], ['Спасибо, Ар-Рахман!', 'Выбери, за что благодарен', 'sun', t.second]].forEach(([title, detail, name, color, target], i) => {
        const y = 509 + 78 * i;
        rect(title, 18, y, 354, 68, t.panel, 19, t.edge);
        rect('Значок игры', 28, y + 12, 44, 44, color, 13);
        ico(name, 39, y + 23, 22);
        txt(title, 82, y + 12, 247, 22, 14, { weight: 800 });
        txt(detail, 82, y + 35, 227, 18, 12, { color: t.muted });
        rect('Запуск игры', 328, y + 19, 30, 30, t.soft, 15);
        ico('play', 336, y + 27, 14);
        if (target) hit(title, 18, y, 354, 68, target);
      });
      button('Далее', 18, 751, 354, 55, null, { soft: true });
      rect('Первая игра · прогресс', 53, 794, 139, 3, t.edge, 2);
      rect('Вторая игра · прогресс', 198, 794, 139, 3, t.edge, 2);
      txt('Пройди обе игры', 18, 807, 354, 23, 12, { align: 'center', color: t.muted });
    } else {
      const found = screen === 'found';
      const y = paper ? 137 : 117;
      const h = paper ? 444 : 577;
      if (paper) rect('Арка', 18, y - 4, 354, h + 8, '#f7d4b8', 23, '#e8b99a', true);
      img(asset('game'), paper ? 23 : 0, y, paper ? 344 : 390, h, paper ? 19 : 0, .50, paper ? [145, 145, 21, 21] : null);
      header('Ар-Рахман', key('lesson'), found ? 'Дождь поит растения!' : 'Потяни каплю к цветку.');
      txt('Найди пять благ', 22, 83, 242, 30, 16, { weight: 800 });
      rect('Счётчик находок', 300, 82, 70, 32, t.soft, 11);
      txt(found ? '1 из 5' : '0 из 5', 300, 82, 70, 32, 13, { weight: 800, align: 'center' });
      const dropY = paper ? 300 : 282;
      if (!found) {
        ico('water', 163, dropY - 5, 64);
        ico('down', 180, dropY + 64, 28, '#ffffff');
        hit('Потянуть каплю', 157, dropY - 13, 76, 77, key('found'), null, true);
      }
      const instructionsY = paper ? 601 : 683;
      rect('Игровая подсказка', 18, instructionsY, 354, 81, t.panel, 21, t.edge, !paper);
      txt(found ? 'Дождь поит\nрастения!' : 'Потяни каплю\nк цветку', 33, instructionsY + 8, 262, 65, 27, { weight: 850, serif: paper, leading: 27 });
      rect('Жест', 311, instructionsY + 19, 44, 44, t.soft, 14);
      ico(found ? 'check' : 'drop', 322, instructionsY + 30, 22);
      const symbolNames = ['drop', 'apple', 'heart', on ? 'cat' : 'bowl', 'bed'];
      symbolNames.forEach((name, i) => {
        const x = 53 + i * 57;
        rect(`Находка ${i + 1}`, x, 779, 56 - 8, 46, i === 0 ? (found ? t.primary : t.first) : t.panel, 14, i === 0 ? t.primary : t.edge);
        ico(i === 0 && found ? 'check' : name, x + 13, 791, 22, i === 0 && found ? t.onPrimary : t.ink);
      });
    }
    return nodes;
  }
  return { width, height, themes, labels, visibility, settingsFor, svg, make };
})();
if (typeof module !== 'undefined') module.exports = Kids;
