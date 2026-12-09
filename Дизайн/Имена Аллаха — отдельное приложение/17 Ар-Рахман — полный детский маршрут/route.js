const Route = (() => {
  const { themes, visibility, svg } = Kids;
  const giftIds = ['rain', 'apple', 'hug', 'cat', 'bed'];
  const gifts = {
    rain: { label: 'Дождь', icon: 'drop', cue: 'Потяни каплю\nк цветку', success: 'Дождь поит растения!', tip: 'Возьми каплю и опусти её к цветку.', alt: 'Коснись капли' },
    apple: { label: 'Яблоко', icon: 'apple', cue: 'Положи яблоко\nв корзину', success: 'У нас есть вкусная еда!', tip: 'Найди красное яблоко на ветке.', alt: 'Коснись яблока' },
    hug: { label: 'Объятия', icon: 'heart', cue: 'Обними маму', success: 'С близкими тепло!', tip: 'На картинке мама ждёт объятия.', alt: 'Коснись сердца', offCue: 'Укрой скамейку\nпледом', offTip: 'Коснись мягкого пледа.', offAlt: 'Коснись пледа', offLabel: 'Тепло и забота' },
    cat: { label: 'Кошка', icon: 'cat', cue: 'Погладь кошку', success: 'О маленьких можно заботиться!', tip: 'Кошка отдыхает рядом с котятами.', alt: 'Коснись кошки', offCue: 'Наполни миску\nводой', offTip: 'Коснись миски рядом с кувшином.', offAlt: 'Коснись миски', offLabel: 'Забота о животных', offIcon: 'bowl' },
    bed: { label: 'Кровать', icon: 'bed', cue: 'Подтяни одеяло', success: 'У нас есть место для отдыха!', tip: 'Потяни одеяло к подушке.', alt: 'Коснись одеяла' },
  };
  const reasons = {
    mother: { label: 'Мама', offLabel: 'Забота мамы', icon: 'heart', image: 'hug' },
    toy: { label: 'Игрушка', icon: 'toy' },
    food: { label: 'Еда', icon: 'apple', image: 'apple' },
    sun: { label: 'Солнце', icon: 'sun' },
  };
  const sections = {
    'Первый вход и профиль': {
      welcome: 'Первый запуск · хадис', intro: 'Представься · пустое поле', 'intro-ready': 'Представься · введено имя',
      'adult-entry': 'Переход во взрослый режим', map: 'Карта · первый вход', guide: 'Вход в мир',
      profile: 'Мой профиль · младший', 'profile-older': 'Мой профиль · старший',
      companion: 'Выбор спутника или подсказок', 'companion-1': 'Первый вариант выбран', 'companion-2': 'Второй вариант выбран', 'companion-3': 'Третий вариант выбран',
    },
    'Карточка, назначение и история': {
      task: 'Для тебя · назначено', 'task-empty': 'Для тебя · без задания', 'task-progress': 'Для тебя · в работе', 'task-done': 'Для тебя · выполнено',
      'map-resume': 'Карта · после паузы', names: 'Указатель и локации', 'names-finished': 'Указатель · после зачёта',
      ...Object.fromEntries(giftIds.flatMap(id=>[
        ['map-resume-'+id,'Карта · пауза · '+gifts[id].label],['task-progress-'+id,'Для тебя · продолжить · '+gifts[id].label],
      ])),
      lesson: 'Карточка · 0 из 2 игр', pronounce: 'Произношение', 'pronounce-normal': 'Произношение · обычный темп',
      'pronounce-slow': 'Произношение · медленно', 'audio-off': 'Озвучка выключена',
      story: 'История · После дождя',
    },
    'Игра 1 · Пять благ': Object.fromEntries(giftIds.flatMap(id => [
      [id, gifts[id].label + ' · задание'], [id + '-found', gifts[id].label + ' · найдено'],
      [id + '-retry', gifts[id].label + ' · мягкая ошибка'], [id + '-help', gifts[id].label + ' · подсказка'],
    ])),
    'Игра 2 · Благодарность': {
      findings: 'Мои находки · 5 из 5', 'lesson-one': 'Карточка · 1 из 2 игр', thanks: 'Выбор благодарности',
      ...Object.fromEntries(Object.entries(reasons).map(([id, value]) => ['thanks-' + id, 'Выбор · ' + value.label])),
      'thanks-reviewed': 'Благодарность · подтверждённый выбор', 'lesson-done': 'Карточка · 2 из 2 игр',
    },
    'Награда, коллекция и повторение': {
      reward: 'Первая награда', 'collection-empty': 'Коллекция · до занятия', collection: 'Коллекция · после награды',
      keepsake: 'Изученная карточка', home: 'Вместе дома', 'map-finished': 'Карта · Ар-Рахман изучен', next: 'Точка 02 · закрыта после зачёта', 'next-preview':'Точка 02 · закрыта до зачёта',
      'sync-pending': 'Офлайн · урок сохранён на устройстве', 'sync-error': 'Офлайн · отправка не удалась',
      repeat: 'Повторение · имя дня', 'repeat-question': 'Повторение · новый пример', 'repeat-help': 'Повторение · подсказка',
      'repeat-retry': 'Повторение · мягкая ошибка', 'repeat-ok': 'Повторение · самостоятельно', 'repeat-aided': 'Повторение · с подсказкой', 'repeat-later': 'Повторение · отложено',
    },
  };
  const labels = Object.assign({}, ...Object.values(sections));
  const demos = ['welcome','intro','intro-ready','map','guide','profile','companion','task','task-empty','map-resume','lesson','pronounce','audio-off','story',...giftIds.flatMap(id => [id, id+'-found']),'rain-retry','rain-help','findings','lesson-one','thanks','thanks-mother','thanks-reviewed','lesson-done','sync-pending','sync-error','reward','collection-empty','collection','keepsake','home','map-finished','next','names-finished','repeat','repeat-question','repeat-help','repeat-ok','repeat-later','settings-map'];
  const noSettings = new Set(['welcome','intro','intro-ready','adult-entry','audio-off']);
  const settingsFor = Object.keys(labels).filter(screen => !noSettings.has(screen));
  const screens = [...Object.keys(labels), ...settingsFor.map(screen => 'settings-' + screen)];

  function make(theme, view, screen, data = {}) {
    const t = themes[theme];
    const paper = theme === 'paper';
    const on = view === 'on';
    const name = data.name ?? (paper ? 'Алия' : 'Юсуф');
    const shortName = Array.from(name).length > 15 ? Array.from(name).slice(0, 14).join('') + '…' : name;
    const key = (next, newTheme = theme, newView = view) => `${newTheme}/${newView}/${next}`;
    const art = id => `${theme}-${view}-${id}`;
    const setting = screen.startsWith('settings-');
    const nodes = [];
    const add = (kind, name, x, y, w, h, extra) => nodes.push({ kind, name, x, y, w, h, ...extra });
    const rect = (name, x, y, w, h, fill, r = 0, border, shadow) =>
      add('rect', name, x, y, w, h, { fill, r, border, shadow });
    const text = (value, x, y, w, h, size, opts = {}) =>
      add('text', value, x, y, w, h, { value, size, color: t.ink, weight: 600, ...opts });
    const icon = (name, x, y, size, color = t.ink) => add('icon', name, x, y, size, size, { color });
    const picture = (asset, x, y, w, h, r = 0, focus = .5, corners) =>
      add('art', asset, x, y, w, h, { asset, r, focus, corners });
    const action = (name, x, y, w, h, to, meta = {}) =>
      add('hit', name, x, y, w, h, { to: to ? key(to) : null, ...meta });
    const align = { align: 'center' };
    const muted = { color: t.muted, weight: 570 };
    const title = (value, y, opts = {}) =>
      text(value, 24, y, 342, opts.h ?? 53, opts.size ?? 32, { weight: 850, serif: paper, leading: 32, ...opts });
    const copy = (value, y, opts = {}) =>
      text(value, 26, y, 338, opts.h ?? 61, opts.size ?? 16, { ...muted, leading: 21, ...opts });
    const control = (label, glyph, x, y, to, meta = {}) => {
      rect(label, x, y, 44, 44, t.panel, paper ? 22 : 14, t.edge, true);
      icon(glyph, x + 12, y + 12, 20);
      action(label, x, y, 44, 44, to, meta);
    };
    const header = (label, back = 'map', speech) => {
      if (back) control('Назад', 'back', 18, 19, back);
      text(label, 72, 19, noSettings.has(screen) ? 231 : 193, 44, 16, { align: 'center', weight: 800 });
      if (!noSettings.has(screen)) control('Настройки', 'settings', 278, 19, 'settings-' + screen);
      if (speech) control('Озвучить', 'audio', 328, 19, null, { audio: speech });
    };
    const button = (label, y, to, opts = {}) => {
      const { x = 20, w = 350, h = 51, soft = false, glyph, meta } = opts;
      rect(label, x, y, w, h, soft ? t.soft : t.primary, 15, soft ? t.edge : null);
      const color = soft ? t.ink : t.onPrimary;
      if (glyph) icon(glyph, x + 14, y + (h - 20)/2, 20, color);
      text(label, x + (glyph ? 38 : 8), y, w - (glyph ? 47 : 16), h, opts.size ?? 15, { ...align, weight: 800, color });
      if (to || meta) action(label, x, y, w, h, to, meta);
    };
    const tile = (title, sub, glyph, y, to, opts = {}) => {
      const h = opts.h ?? 66;
      rect(title, 20, y, 350, h, t.panel, 17, opts.selected ? t.mark : t.edge);
      rect('Подложка значка', 31, y + (h - 42)/2, 42, 42, opts.selected ? t.soft : t.first, 12);
      icon(glyph, 42, y + (h - 20)/2, 20);
      text(title, 84, y + (sub ? 10 : 0), 244, sub ? 24 : h, 15, { weight: 800 });
      if (sub) text(sub, 84, y + 35, 249, 19, 12, muted);
      if (to || opts.meta || opts.selected) icon(opts.selected ? 'check' : 'arrow', 332, y + (h - 16)/2, 16);
      if (to || opts.meta) action(title, 20, y, 350, h, to, opts.meta);
    };
    if (setting) {
      const original = Kids.make(theme, view, screen);
      original.forEach(node => {
        if (node.name === 'По умолчанию включено') {
          node.value = on ? 'Сейчас показ включён' : 'Сейчас показ выключен';
        }
        if (node.kind === 'art' && node.y === 608) { node.y = 644; node.h = 96; }
      });
      rect('Звук', 20, 586, 350, 48, t.panel, 14, t.edge);
      icon('audio', 32, 600, 20);
      text(data.muted ? 'Звук выключен' : 'Звук включён', 63, 586, 246, 48, 14, { weight:750 });
      action('Переключить звук', 20, 586, 350, 48, null, { effect:data.muted ? 'sound-on' : 'sound-off' });
      original.push(...nodes);
      return original;
    }
    if (paper) {
      rect('Край страницы', 7, 7, 376, 830, null, 25, '#dfc3aa');
      rect('Внутренний край', 10, 10, 370, 824, null, 23, '#fff5e3');
    }

    const mapMode = screen.startsWith('map');
    const lessonMode = screen.startsWith('lesson');
    if (mapMode) {
      const finished = screen === 'map-finished';
      const resumed = screen.startsWith('map-resume');
      const pausedGift = screen.startsWith('map-resume-') ? screen.slice(11) : null;
      const original = Kids.make(theme, view, 'map').filter(n =>
        !(n.kind === 'hit' && n.audio) && !(n.x >= 271 && n.y >= 659 && n.y < 704));
      const main = finished ? 'repeat' : data.resume ?? pausedGift ?? (resumed ? 'apple' : 'lesson');
      const assignment = data.assignmentState ?? (finished ? 'completed' : resumed ? 'in-progress' : 'assigned');
      for (const n of original) {
        if (n.name === 'Значок имени' && finished) n.fill = t.second;
        if (n.value === 'Первое имя') n.value = finished ? 'Имя изучено' : resumed ? 'Продолжи с того же места' : n.value;
        if (finished && n.kind === 'icon' && n.name === 'bag') n.name = 'book';
        if (n.kind === 'hit' && n.name === 'Открыть Ар-Рахман') {
          n.to = key(finished ? 'keepsake' : main);
          if (resumed) n.name = 'Продолжить Ар-Рахман';
        }
        if (n.kind === 'hit' && n.name === 'Настройки') n.to = key('settings-' + screen);
      }
      const [x,y] = paper ? [272, 378] : [227, 355];
      original.push({ kind:'hit', name:'Почему Ар-Рахим закрыт', x:x-24, y:y-24, w:48, h:48, to:key(finished ? 'next' : 'next-preview') });
      if (finished) {
        const [firstX,firstY] = paper ? [195,484] : [188,512];
        original.push({kind:'rect',name:'Имя изучено',x:firstX+11,y:firstY+11,w:23,h:23,fill:t.mark,r:12,border:t.panel});
        original.push({kind:'icon',name:'check',x:firstX+16,y:firstY+16,w:13,h:13,color:'#ffffff'});
        if (!paper) {
          original.push({kind:'art', name:'Цветок на карте', asset:art('reward'), x:155, y:478, w:66, h:66, r:33, focus:.18});
          original.push({kind:'hit', name:'Открыть награду в саду', x:150, y:473, w:76, h:76, to:key('collection')});
        }
      }
      nodes.length = 0;
      nodes.push(...original);
      button(finished ? 'Повторить' : resumed ? 'Продолжить' : 'Начать', 659, main, {x:244,w:114,h:45,size:14});
      action('Озвучить карту', 328, 19, 44, 44, null, { audio: finished ? 'Ты изучил имя Ар-Рахман. Его можно повторить.' : resumed ? 'Продолжи урок Ар-Рахман.' : 'Открой первое имя. Ар-Рахман.' });
      const taskTarget = { none:'task-empty', assigned:'task', completed:'task-done', 'in-progress':pausedGift ? 'task-progress-'+pausedGift : 'task-progress' }[assignment];
      button(assignment === 'completed' ? 'Задание готово' : 'Для тебя', 729, taskTarget, { x: 20, w: 167, h:30, glyph:assignment === 'completed' ? 'check' : 'book', soft:true, size:13 });
      button('Мой профиль', 729, 'profile', { x: 195, w: 175, h: 30, glyph:'settings', soft: true, size:13 });
      action('Коллекция', 202, 769, 160, 49, finished ? 'collection' : 'collection-empty');
      return nodes;
    }

    if (lessonMode) {
      const done = screen === 'lesson-done';
      const one = done || screen === 'lesson-one';
      const original = Kids.make(theme, view, 'lesson');
      nodes.length = 0;
      nodes.push(...original.filter(n => n.y < 751));
      for (const n of nodes) {
        if (n.name === 'Настройки' && n.kind === 'hit') n.to = key('settings-' + screen);
        if (n.name === 'Назад' && n.kind === 'hit' && data.completed) n.to = key('map-finished');
        if (n.name === 'Послушать имя' && n.kind === 'hit') { n.to = key('pronounce'); n.audio = null; }
        if (n.name === 'Помоги — прояви милость' && n.kind === 'hit') n.to = key(one ? 'findings' : 'story');
        if (n.kind === 'text' && n.value === '0 из 2') n.value = done ? '2 из 2' : one ? '1 из 2' : n.value;
      }
      if (one) {
        rect('Первая галочка', 328, 528, 30, 30, t.mark, 15);
        icon('check', 335, 535, 16, '#ffffff');
        action(done ? 'Благодарность' : 'Спасибо, Ар-Рахман!', 18, 587, 354, 68, done ? 'thanks-reviewed' : 'thanks');
      } else {
        rect('Вторая игра ждёт первую', 328, 606, 30, 30, t.soft, 15);
        icon('lock', 335, 613, 16);
      }
      if (done) {
        rect('Вторая галочка', 328, 606, 30, 30, t.mark, 15);
        icon('check', 335, 613, 16, '#ffffff');
      }
      button('Далее', 754, done ? 'reward' : null, { soft: !done, meta: done ? { effect:'complete' } : undefined });
      rect('Прогресс первой игры', 66, 792, 126, 3, one ? (done ? t.onPrimary : t.mark) : t.edge, 2);
      rect('Прогресс второй игры', 198, 792, 126, 3, done ? t.onPrimary : t.edge, 2);
      text(done ? 'Обе игры пройдены' : 'Пройди обе игры', 20, 806, 350, 26, 12, { ...align, ...muted });
      return nodes;
    }

    if (screen === 'welcome' || screen === 'adult-entry') {
      picture(art('map'), 19, 20, 352, 303, 26, .47);
      title('Книга имён', 343, align);
      if (screen === 'adult-entry') {
        copy('Взрослый режим «Книги имён»', 407, { ...align, h:45 });
        button('Вернуться к выбору режима', 755, 'welcome', { soft: true });
      } else {
        text('«У Аллаха — девяносто девять\nимён, сто без одного. Кто\nпостигнет их — войдёт в Рай».', 28, 419, 334, 115, 19, { ...align, serif:true, leading:27, weight:750 });
        copy('Сахих аль-Бухари, 6410 · фрагмент', 553, { ...align, size:13, h:25 });
        button('Детский режим', 691, 'intro', { glyph:'play' });
        button('Взрослый режим', 754, 'adult-entry', { soft:true });
      }
      return nodes;
    }
    if (screen === 'intro' || screen === 'intro-ready') {
      const filled = screen === 'intro-ready';
      header('Первый вход', 'welcome');
      picture(art('map'), 20, 92, 350, 251, 23, .49);
      title('Как тебя зовут?', 366);
      copy('Введи имя или прозвище.', 428, { h:34 });
      rect('Поле имени', 20, 489, 350, 61, t.panel, 16, t.mark);
      text(filled ? shortName : 'Имя или прозвище', 38, 489, 316, 61, 17, filled ? {weight:750} : muted);
      action('Ввести имя', 20, 489, 350, 61, 'intro-ready', { input:true });
      button('Далее', 754, filled ? 'map' : null, { soft: !filled, meta: { submit:true } });
      return nodes;
    }

    if (screen === 'profile' || screen === 'profile-older') {
      const older = screen === 'profile-older';
      header('Мой профиль', data.completed ? 'map-finished' : 'map');
      title(shortName, 91);
      copy('Можешь менять оформление и звук.', 147, { h:42 });
      picture(art('lesson'), 20, 209, 350, 133, 20, .73);
      tile('3–5 лет', 'Крупные цели и короткие подсказки', 'sun', 361, older ? 'profile' : null, { selected: !older, meta:{ effect:'age-3-5'} });
      tile('6–8 лет', 'Больше самостоятельных действий', 'book', 434, older ? null : 'profile-older', { selected: older, meta:{ effect:'age-6-8'} });
      tile(on ? 'Мой спутник' : 'Подсказки в игре', null, on ? 'heart' : 'sun', 519, 'companion');
      tile('Вход в игровой мир', null, 'map', 594, 'guide');
      tile('Указатель имён', null, 'book', 668, 'names');
      button('Оформление и звук', 754, 'settings-' + screen, { soft:true, glyph:'settings' });
      return nodes;
    }

    if (screen === 'companion' || screen.startsWith('companion-')) {
      const selection = Number(screen.at(-1)) || data.companion || 0;
      header(on ? 'Спутник' : 'Подсказки', 'profile');
      title(on ? 'С кем пойдём?' : 'Кто подскажет?', 89);
      copy(on ? 'Выбери друга для прогулки.' : 'Выбери подсказку на карте.', 152, {h:32});
      picture(art(on ? 'story' : 'lesson'), 20, 208, 350, 213, 22, .58);
      const choices = on
        ? [['Адам','Любит задавать вопросы','book'],['Алия','Замечает важные детали','flower'],['Птичка','Показывает, куда идти','arrow']]
        : [['Фонарик','Подсветит нужный предмет','sun'],['Закладка','Отметит, где ты остановился','book'],['Стрелка','Подскажет, куда двигаться','arrow']];
      choices.forEach(([label, hint, glyph], i) => tile(label, hint, glyph, 443 + i*73, 'companion-' + (i+1), { selected:selection === i+1, meta:{ effect:'companion-' + (i+1) } }));
      button('Готово', 754, 'guide', {glyph:'check'});
      return nodes;
    }
    if (screen === 'guide') {
      header('Вход в мир', data.completed ? 'map-finished' : 'map', 'Открой первую точку на карте. Нажми на предмет, чтобы узнать больше.');
      picture(art('map'), 20, 87, 350, 419, 23, .49);
      title(paper ? 'Книга открывается' : 'Сад ждёт тебя', 527, align);
      copy('Коснись точки на карте.\nВ игре можно касаться предметов\nили двигать их пальцем.', 594, { ...align, h:83});
      button('На карту', 754, data.completed ? 'map-finished' : 'map', { glyph:'map' });
      return nodes;
    }
    if (screen === 'names' || screen === 'names-finished') {
      const finished = screen === 'names-finished';
      header('Указатель имён', finished ? 'map-finished' : 'map');
      title('Карта имён', 88);
      copy('99 имён · по 9 в каждой локации', 143, {h:36});
      picture(art('map'), 20, 191, 350, 207, 22, .5);
      tile('01  Ар-Рахман', finished ? 'Изучено' : 'Доступно', 'flower', 417, finished ? 'keepsake' : 'lesson');
      tile('02  Ар-Рахим', 'Урок пока готовится', 'lock', 489, finished ? 'next' : 'next-preview');
      tile('03–09', 'Следующие имена первой локации', 'lock', 561, null);
      tile('10–99', 'Остальные локации', 'lock', 633, null);
      button('Вернуться на карту', 754, finished ? 'map-finished' : 'map', {soft:true});
      return nodes;
    }
    if (screen.startsWith('task')) {
      const complete = screen === 'task-done';
      const resume = screen.startsWith('task-progress');
      const pausedGift = screen.startsWith('task-progress-') ? screen.slice(14) : null;
      if (screen === 'task-empty') {
        header('Для тебя', data.completed ? 'map-finished' : 'map');
        picture(art('map'), 20, 94, 350, 286, 22, .52);
        title('Заданий пока нет', 408);
        copy('На карте можно выбрать занятие.', 473, {h:48});
        button('На карту', 754, data.completed ? 'map-finished' : 'map', {glyph:'map'});
        return nodes;
      }
      header('Для тебя', complete ? 'map-finished' : pausedGift ? 'map-resume-'+pausedGift : resume ? 'map-resume' : 'map', 'Задание от родителя. Познакомься с именем Ар-Рахман и пройди две игры.');
      picture(art('lesson'), 20, 94, 350, 256, 22, .72);
      title('Ар-Рахман', 373);
      copy('Задание от родителя', 426, { h:31, size:15 });
      tile(complete ? 'Выполнено' : resume ? 'Ты уже начал' : 'Пройди две игры', complete ? 'Результат в семейном дневнике' : 'Когда удобно', complete ? 'check' : 'book', 501);
      button(complete ? 'Открыть коллекцию' : resume ? 'Продолжить' : 'Начать урок', 754, complete ? 'collection' : data.resume ?? pausedGift ?? (resume ? 'apple' : 'lesson'), { glyph:complete ? 'book' : 'play', meta:complete ? undefined : { effect:'assignment' } });
      return nodes;
    }

    if (screen.startsWith('pronounce') || screen === 'audio-off') {
      header('Произношение', 'lesson');
      picture(art('lesson'), 20, 91, 350, 232, 21, .71);
      text('الرَّحْمَٰنُ', 32, 336, 326, 90, 62, { ...align, arabic:true, weight:400 });
      title('Ар-Рахман', 429, align);
      copy('Милостивый', 487, { ...align, h:28 });
      if (screen === 'audio-off') {
        copy('Звук выключен. Можно прочитать имя\nили включить звук.', 538, { ...align, h:56 });
        button('Включить звук', 616, 'pronounce', {glyph:'audio', meta:{effect:'sound-on'}});
      } else {
        button(screen === 'pronounce-normal' ? 'Повторить произношение' : 'Слушать произношение', 538, 'pronounce-normal', {glyph:'audio', meta:{audio:'الرَّحْمَٰنُ',playOnLoad:true}});
        button(screen === 'pronounce-slow' ? 'Повторить медленно' : 'Слушать медленно', 599, 'pronounce-slow', {soft:true, glyph:'audio', meta:{audio:'الرَّحْمَٰنُ',slower:true,playOnLoad:true}});
        button('Выключить звук', 660, 'audio-off', {soft:true, meta:{effect:'sound-off'}});
        if (screen !== 'pronounce') text(screen === 'pronounce-normal' ? 'Обычный темп' : 'Медленный темп', 20, 717, 350, 25, 12, { ...align, ...muted });
      }
      button('К карточке имени', 754, 'lesson', {soft:true});
      return nodes;
    }

    if (screen === 'story') {
      const line = on ? `${paper ? 'Алия вышла' : 'Юсуф вышел'} в сад после дождя. На яблоне блестели капли. Под деревом кошка согревала котят.` : 'Дождь закончился. На яблоне блестят капли. В саду есть еда, вода и тёплое место для отдыха.';
      header('Ар-Рахман', 'lesson', line);
      title('После дождя', 92);
      picture(art('story'), 20, 156, 350, 374, 24, .52);
      copy(on ? `${paper ? 'Алия вышла' : 'Юсуф вышел'} в сад после дождя.\nНа яблоне блестели капли.\nКошка согревала котят.` : 'На яблоне блестят капли.\nВ саду есть еда, вода и тёплое\nместо для отдыха.', 547, {h:95});
      button(data.completed ? 'К коллекции' : 'К игре', 754, data.completed ? 'collection' : 'rain', {glyph:data.completed ? 'book' : 'play', meta:data.completed ? undefined : {effect:'start-lesson'}});
      return nodes;
    }

    const [gift, state] = screen.split('-');
    if (Object.hasOwn(gifts, gift)) {
      const g = gifts[gift];
      const i = giftIds.indexOf(gift);
      const found = state === 'found';
      const help = state === 'help';
      const retry = state === 'retry';
      const label = !on && g.offLabel ? g.offLabel : g.label;
      const glyph = on ? g.icon : g.offIcon ?? g.icon;
      const cue = !on && g.offCue ? g.offCue : g.cue;
      const tip = !on && g.offTip ? g.offTip : g.tip;
      const alt = !on && g.offAlt ? g.offAlt : g.alt;
      const get = gift + '-found';
      const after = i === giftIds.length - 1 ? 'findings' : giftIds[i+1];
      const count = data.gifts ? new Set(data.gifts).size : i + Number(found);
      header('Ар-Рахман', 'lesson', found ? g.success : help ? tip : cue.replace('\n',' '));
      text('Найди пять благ', 22, 80, 235, 32, 16, {weight:800});
      rect('Счётчик находок', 296, 80, 74, 34, t.soft, 12);
      text(count + ' из 5', 296, 80, 74, 34, 13, { ...align, weight:830 });
      const y = 124;
      const x = paper ? 23 : 0;
      const w = paper ? 344 : 390;
      if (paper) rect('Бумажная арка', 18, 120, 354, 430, '#f7d4b8', 24, t.edge, true);
      picture(art(gift === 'rain' ? 'game' : gift), x, y, w, 421, paper ? 22 : 0, .50, paper ? [122,122,20,20] : null);
      if (!found) {
        const [cx,ay] = {
          rain:[195,284], apple:[218,228], hug:on ? [224,374] : [232,313],
          cat:on ? [205,365] : [245,379], bed:[191,358],
        }[gift];
        if (!retry && !help) action('Попробовать это место', x, y, w, 421, gift + '-retry');
        if (gift === 'rain') { icon('water', cx - 31, ay, 62); icon('down', cx - 13, ay + 64, 26, '#ffffff'); }
        else {
          rect('Интерактивная цель', cx-23, ay, 46, 46, t.panel, 23, t.primary, true);
          icon(glyph, cx-12, ay+11, 24);
        }
        const drop = { rain:[180,430,90], apple:[221,433,108], bed:[192,303,95] }[gift];
        action(alt, cx-52, ay-21, 104, 87, get, { drag:!!drop, drop, retry:key(gift+'-retry'), effect:'gift-' + gift });
      }
      rect('Подсказка к действию', 20, 556, 350, 86, t.panel, 20, t.edge, true);
      text(found ? g.success : help ? tip : retry ? 'Попробуй ещё раз' : cue, 32, 563, 276, 72, found || help ? 20 : 26, { serif:paper, weight:800, leading:25, wrap:true });
      icon(found ? 'check' : glyph, 324, 586, 22);
      if (found) {
        button(i === 4 ? 'Мои находки' : 'Следующая находка', 665, after, {glyph:'arrow'});
      } else {
        button(alt, 655, get, { h:46, glyph, meta:{effect:'gift-' + gift} });
        button(retry ? 'Попробовать снова' : 'Подсказка', 710, retry ? gift : gift + '-help', { x:20, w:219, h:44, soft:true, glyph:retry ? 'arrow' : 'sun', meta:retry ? undefined : {effect:'help'} });
        button('Пауза', 710, 'map-resume-' + gift, { x:249, w:121, h:44, soft:true });
      }
      giftIds.forEach((id, idx) => {
        const marked = data.gifts ? data.gifts.includes(id) : idx < count;
        const position = 46 + idx * 61;
        rect(gifts[id].label, position, 777, 52, 45, marked ? t.primary : idx === i ? t.first : t.panel, 13, idx === i ? t.primary : t.edge);
        icon(marked ? 'check' : (!on && gifts[id].offIcon ? gifts[id].offIcon : gifts[id].icon), position + 15, 789, 22, marked ? t.onPrimary : t.ink);
        if (marked) action('Повторить · ' + (id === gift ? label : gifts[id].label), position, 777, 52, 45, null, {audio: gifts[id].success});
      });
      return nodes;
    }

    if (screen === 'findings') {
      header('Ар-Рахман', 'lesson-one', 'Ты нашёл пять благ.');
      title('Мои находки', 93);
      copy('Пять благ, которые ты заметил.', 151, {h:41});
      giftIds.forEach((id,i)=>tile(!on ? gifts[id].offLabel ?? gifts[id].label : gifts[id].label, gifts[id].success, !on ? gifts[id].offIcon ?? gifts[id].icon : gifts[id].icon, 211 + i*81, null, { selected:true, meta:{audio:gifts[id].success} }));
      button('Перелистнуть', 754, 'thanks', {glyph:'book'});
      return nodes;
    }
    if (screen === 'thanks' || screen.startsWith('thanks-')) {
      const reviewed = screen === 'thanks-reviewed';
      const choice = reviewed ? data.thanks ?? 'mother' : screen === 'thanks' ? null : screen.slice(7);
      const selected = choice ? reasons[choice] : null;
      header('Ар-Рахман', reviewed ? 'lesson-done' : 'lesson-one', reviewed ? 'Ты уже выбрал, за что благодарен.' : 'Выбери, за что хочется поблагодарить сегодня.');
      title('Спасибо,\nАр-Рахман!', 83, {h:83});
      copy(reviewed ? 'Твой выбор' : 'За что ты благодарен сегодня?', 168, {h:55});
      Object.entries(reasons).forEach(([id, reason], i) => {
        const x = 20 + i%2*180, y = 236 + Math.floor(i/2)*164;
        const label = (!on && reason.offLabel) || reason.label;
        rect(label, x, y, 170, 152, t.panel, 18, choice === id ? t.mark : t.edge);
        if (reason.image) picture(art(reason.image), x+5, y+5, 160, 107, 13, .52);
        else {
          rect('Значок благодарности', x+48, y+16, 74, 74, i === 1 ? t.first : t.second, 26);
          icon(reason.icon, x+67, y+35, 36);
        }
        text(label, x+6, y+111, 158, 36, 16, {...align, weight:800});
        if (choice === id) { rect('Выбрано', x+133, y+12, 25, 25, t.mark, 13); icon('check',x+139,y+18,13,'#ffffff'); }
        if (!reviewed) action(label, x,y,170,152,'thanks-' + id, {effect:'choose-' + id});
      });
      if (selected) copy('Можно сказать вслух: «Спасибо,\nАр-Рахман!»', 583, { ...align, h:58 });
      button(reviewed ? 'К карточке имени' : 'Далее', 754, choice ? 'lesson-done' : null, {soft:!choice, glyph:choice ? 'arrow' : undefined, meta:choice && !reviewed ? {effect:'confirm-' + choice} : undefined});
      return nodes;
    }

    if (screen === 'sync-pending' || screen === 'sync-error') {
      const failed = screen === 'sync-error';
      header('Ар-Рахман', 'lesson-done');
      picture(art('lesson'), 20, 94, 350, 289, 24, .69);
      title(failed ? 'Пока не отправилось' : 'Урок сохранён', 409, {size:29});
      copy(failed ? 'Ответы остались на устройстве.\nПопробуем отправить их снова.' : 'Ответы сохранены на устройстве.\nОтправим их, когда появится связь.', 478, {h:72});
      tile('Ожидает отправки', 'Награда появится после подтверждения', 'book', 581);
      button(failed ? 'Повторить отправку' : 'На карту', 754, failed ? 'sync-pending' : 'map', {glyph:failed ? 'arrow' : 'map'});
      return nodes;
    }

    if (screen === 'reward') {
      header('Ар-Рахман', 'map-finished', 'Ты познакомился с именем Ар-Рахман.');
      title('Первая награда', 89, align);
      picture(art('reward'), 20, 153, 350, 358, 26, .5);
      if (paper) {
        icon('flower', 263, 286, 21, t.mark);
        text('Ар-Рахман', 224, 313, 98, 23, 12, { ...align, serif:true, color:t.ink, weight:800 });
      } else {
        icon('flower', 263, 361, 25, t.mark);
        text('Ар-Рахман', 223, 399, 106, 23, 14, { ...align, color:t.ink, weight:800 });
      }
      title(paper ? 'Новая страница' : 'Цветок расцвёл', 532, align);
      copy('Карточка «Ар-Рахман»\nтеперь в твоей коллекции.', 590, { ...align, h:64 });
      button(paper ? 'Открыть в коллекции' : 'Посмотреть в моём саду', 690, paper ? 'collection' : 'map-finished', {glyph:'flower'});
      button('Вместе дома', 754, 'home', {soft:true});
      return nodes;
    }
    if (screen === 'collection' || screen === 'collection-empty') {
      const empty = screen === 'collection-empty';
      header('Коллекция', empty ? 'map' : 'map-finished');
      title(paper ? 'Моя полка' : 'Моя коллекция', 88);
      copy(empty ? 'Первая карточка появится после урока.' : '1 имя в коллекции', 148, {h:43});
      picture(art(empty ? 'map' : 'reward'), 20, 214, 350, 284, 23, .49);
      tile(empty ? 'Первая карточка' : 'Ар-Рахман', empty ? 'Пока закрыто' : 'Милостивый · изучено', empty ? 'lock' : 'flower', 521, empty ? null : 'keepsake');
      if (!empty) tile('Имя дня', 'Короткое повторение', 'sun', 598, 'repeat');
      button(empty ? 'На карту' : 'Все имена', 754, empty ? 'map' : 'names-finished', {soft:true, glyph:'map'});
      return nodes;
    }
    if (screen === 'keepsake' || screen === 'next' || screen === 'next-preview') {
      const next = screen !== 'keepsake';
      const back = screen === 'next-preview' ? 'map' : 'map-finished';
      header(next ? 'Карта имён' : 'Коллекция', next ? back : 'collection');
      picture(art(next ? 'map' : 'reward'), 20, 90, 350, 293, 24, .5);
      title(next ? 'Ар-Рахим' : 'Ар-Рахман', 398);
      copy(next ? 'Урок пока готовится.' : 'Милостивый · изучено', 457, {h:43});
      if (next) copy(screen === 'next-preview' ? 'На карте есть урок про Ар-Рахмана.' : 'Ар-Рахмана можно повторить\nиз коллекции.', 523, {h:62});
      else {
        tile('Послушать имя', null, 'audio', 526, null, {meta:{audio:'الرَّحْمَٰنُ'}});
        tile('Вспомнить историю', null, 'book', 603, 'story');
      }
      button(next ? 'На карту' : 'Повторить', 754, next ? back : 'repeat', {glyph:next ? 'map' : 'book'});
      return nodes;
    }
    if (screen === 'home') {
      header('Вместе дома', 'reward', 'За что тебе хочется поблагодарить сегодня?');
      picture(art('hug'), 20, 92, 350, 316, 24, .5);
      title('Вспомни дома', 435);
      copy('Вечером назови одно или два блага\nсегодняшнего дня. Можно вместе\nс мамой или папой.', 500, {h:91});
      button('На карту', 754, 'map-finished', {glyph:'map'});
      return nodes;
    }
    if (screen.startsWith('repeat')) {
      const end = ['repeat-ok','repeat-aided','repeat-later'].includes(screen);
      const simple = screen === 'repeat';
      const assisted = screen === 'repeat-help' || data.repeatHelp;
      header('Повторение', 'collection', 'Вспомни, что означает имя Ар-Рахман.');
      picture(art(simple || end ? 'reward' : 'story'), 20, 92, 350, 270, 24, .51);
      if (simple) {
        title('Имя дня', 383);
        copy('Вспомни, что означает Ар-Рахман.', 449, {h:43});
        tile('Послушать имя', null,'audio', 523, null, {meta:{audio:'الرَّحْمَٰنُ'}});
        button('Вспомнить вместе', 689, 'repeat-question', {glyph:'arrow',meta:{effect:'repeat-start'}});
        button('Повторю позже', 754, 'repeat-later', {soft:true,meta:{effect:'repeat-skip'}});
      } else if (end) {
        title(screen === 'repeat-later' ? 'В другой раз' : 'Ты вспомнил!', 383);
        copy(screen === 'repeat-later' ? 'Карточка ждёт тебя в коллекции.' : screen === 'repeat-aided' ? 'Получилось с подсказкой.' : 'Ты ответил самостоятельно.', 449, {h:61});
        button('К коллекции', 754, 'collection', {glyph:'book'});
      } else {
        title('Что помогает?', 382);
        copy(screen === 'repeat-retry' ? 'Подумай ещё раз. Что нужно ростку?' : assisted ? 'Подсказка: после дождя растения пьют.' : 'Росток засыхает. Чем ему помочь?', 437, {h:45, size:14});
        tile('Полить росток', null,'drop', 495, assisted ? 'repeat-aided' : 'repeat-ok', {meta:{effect:assisted ? 'repeat-assisted' : 'repeat-independent'}});
        tile('Оставить как есть', null,'sun', 570, 'repeat-retry');
        button(assisted ? 'Повторю позже' : 'Подсказка', 754, assisted ? 'repeat-later' : 'repeat-help', {soft:true, meta:{effect:assisted ? 'repeat-skip' : 'repeat-help'}});
      }
      return nodes;
    }
    throw new Error('Неизвестный экран ' + screen);
  }
  return { sections, labels, screens, demos, settingsFor, gifts, giftIds, reasons, make, themes, visibility, svg, width:390, height:844 };
})();
if (typeof module !== 'undefined') module.exports = Route;
