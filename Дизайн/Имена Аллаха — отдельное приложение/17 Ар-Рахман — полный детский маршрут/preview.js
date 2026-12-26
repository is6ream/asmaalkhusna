(() => {
  const { width, height, themes, visibility, labels, screens, make, svg } = Route;
  const params = new URLSearchParams(location.search);
  const png = params.has('png');
  const staticPreview = png || params.has('demo');
  const withAssignment = params.get('assignment') === '1';
  const main = document.querySelector('.phone');
  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem('zungara-rahman-v2-' + key)) ?? fallback; }
    catch { return fallback; }
  }
  function write(key, data) {
    if (staticPreview) return;
    try { localStorage.setItem('zungara-rahman-v2-' + key, JSON.stringify(data)); } catch {}
  }
  const requestedProfile = params.get('profile') ?? read('active', null);
  const fresh = { gifts: [], thanks: null, completed: false, assignment: withAssignment ? 'assigned' : 'none', usedHelp: false };
  let data = staticPreview || !requestedProfile ? null : read('profile-' + requestedProfile, fresh);
  const theme = [params.get('theme'), data?.theme, 'paper'].find(value => Object.hasOwn(themes, value));
  const view = [params.get('view'), data?.view, 'on'].find(value => Object.hasOwn(visibility, value));
  const requested = params.get('screen');
  let screen = screens.includes(requested) ? requested : (data ? 'map' : 'welcome');
  if (data) {
    data.theme = theme;
    data.view = view;
    const map = data.completed ? 'map-finished' : data.resume ? 'map-resume' : 'map';
    if (screen === 'map' || (screen === 'map-finished' && !data.completed)) screen = map;
    if (screen === 'next' || screen === 'next-preview') screen = data.completed ? 'next' : 'next-preview';
    if (screen === 'names' || screen === 'names-finished') screen = data.completed ? 'names-finished' : 'names';
    if (screen === 'collection' && !data.completed) screen = 'collection-empty';
    if (['reward', 'keepsake', 'home'].includes(screen) && !data.completed) screen = map;
    if (screen === 'profile' && data.age === '6-8') screen = 'profile-older';
    if (screen.startsWith('task')) {
      if (!data.assignment || data.assignment === 'none') screen = 'task-empty';
      if (data.assignment === 'completed') screen = 'task-done';
      if (data.assignment === 'assigned') screen = 'task';
      if (data.assignment === 'in-progress') screen = 'task-progress';
    }
    if (screen === 'lesson') screen = data.completed || (data.gifts.length === 5 && data.thanks) ? 'lesson-done' : data.gifts.length === 5 ? 'lesson-one' : 'lesson';
    const [gift, state] = screen.split('-');
    const giftIndex = Route.giftIds.indexOf(gift);
    if (giftIndex !== -1) {
      const missing = Route.giftIds.find(id => !data.gifts.includes(id));
      if (screen.endsWith('-found') && !data.gifts.includes(gift)) screen = missing;
      if (missing && giftIndex > Route.giftIds.indexOf(missing)) screen = missing;
      if (state !== 'found' || screen !== gift + '-found') data.resume = screen;
    }
    if (data.gifts.length < Route.giftIds.length && (screen === 'findings' || screen.startsWith('thanks') || ['lesson-one','lesson-done'].includes(screen))) {
      screen = data.resume ?? 'lesson';
    }
    if (screen === 'lesson-done' && !data.thanks) screen = 'lesson-one';
    if (screen.startsWith('thanks') && screen !== 'thanks-reviewed' && data.thanks) screen = 'thanks-reviewed';
    if (screen === 'thanks-reviewed' && !data.thanks) screen = 'thanks';
    if (screen.startsWith('thanks-') && screen !== 'thanks-reviewed' && screen !== 'thanks-' + data.thanksDraft) screen = 'thanks';
    if (screen === 'story' || screen === 'thanks') data.resume = screen;
    if (screen === 'findings') data.resume = data.thanks ? 'lesson-done' : 'thanks';
    write('profile-' + requestedProfile, data);
  }
  if (png) document.body.classList.add('png');
  main.style.background = themes[theme].page;
  main.setAttribute('aria-label', `${themes[theme].title}. ${screen.startsWith('settings-') ? 'Настройки' : labels[screen]}. ${visibility[view]}`);
  const style = (element, values) => Object.assign(element.style, values);
  let input;
  let audio;
  const sound = { 'Дождь поит растения!':'rain', 'У нас есть вкусная еда!':'apple' };
  function speak(line, slower = false) {
    if (data?.muted) return;
    const clip = sound[line];
    if (clip) {
      if (audio) audio.pause();
      audio = new Audio(`assets/${clip}.mp3`);
      audio.playbackRate = slower ? .78 : 1;
      audio.play().catch(() => tts(line, slower));
      return;
    }
    tts(line, slower);
  }
  function tts(line, slower) {
    if (!window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = line.startsWith('الر') ? 'ar' : 'ru-RU';
    utterance.rate = slower ? .68 : .91;
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  }
  function href(id, newProfile = requestedProfile) {
    const [theme, view, screen] = id.split('/');
    const next = new URLSearchParams({ theme, view, screen });
    if (staticPreview) next.set('demo', '1');
    else if (newProfile) next.set('profile', newProfile);
    if (withAssignment) next.set('assignment', '1');
    return '?' + next;
  }
  function go(id, profile) { if (id) location.href = href(id, profile); }

  function submit() {
    const name = input?.value.trim();
    if (!name) { input?.focus(); return; }
    const profile = name.toLocaleLowerCase('ru').normalize();
    const record = { ...read('profile-' + profile, fresh), name, theme, view };
    if (withAssignment && !record.completed && !record.resume) record.assignment = 'assigned';
    write('profile-' + profile, record);
    write('active', profile);
    go(`${theme}/${view}/map`, profile);
  }
  function effect(code) {
    if (!data || !code) return true;
    if (code === 'complete') {
      if (data.gifts.length !== 5 || !data.thanks) return false;
      if (!data.completed) {
        data.completed = true;
        data.awardId = 'names.ar-rahman.card';
        const assigned = data.assignment === 'in-progress';
        data.report = { title:'Ар-Рахман', name:data.name, gifts:[...data.gifts], thanks:data.thanks, usedHelp:data.usedHelp, assignment:assigned ? 'rahman-first-lesson' : null };
        if (assigned) data.assignment = 'completed';
      }
      data.resume = null;
    }
    if (code.startsWith('gift-')) {
      const id = code.slice(5);
      if (!data.gifts.includes(id)) data.gifts.push(id);
      const next = Route.giftIds[Route.giftIds.indexOf(id)+1];
      data.resume = next || 'thanks';
    }
    if (code.startsWith('choose-') && !data.thanks) data.thanksDraft = code.slice(7);
    if (code.startsWith('confirm-')) {
      if (data.gifts.length !== Route.giftIds.length || code !== 'confirm-' + data.thanksDraft || !Route.reasons[data.thanksDraft]) return false;
      data.thanks = data.thanksDraft;
      data.resume = 'lesson-done';
    }
    if (code === 'assignment' && data.assignment === 'assigned') data.assignment = 'in-progress';
    if (code === 'help') data.usedHelp = true;
    if (code.startsWith('companion-')) data.companion = Number(code.at(-1));
    if (code.startsWith('age-')) data.age = code.slice(4);
    if (code.startsWith('sound-')) data.muted = code === 'sound-off';
    if (code === 'repeat-help') data.repeatHelp = true;
    if (code === 'repeat-start') data.repeatHelp = false;
    if (['repeat-independent','repeat-assisted','repeat-skip'].includes(code)) {
      data.lastRepeat = { status:code.slice(7), at:new Date().toISOString() };
    }
    write('profile-' + requestedProfile, data);
    return true;
  }
  function invoke(event, n) {
    event?.preventDefault();
    if (n.submit) { submit(); return; }
    if (!effect(n.effect)) return;
    if (n.audio) {
      speak(n.audio,n.slower);
      if (n.playOnLoad && n.to && screen !== n.to.split('/')[2]) {
        history.replaceState(null,'',href(n.to));
      }
      return;
    }
    if (n.to) go(n.to);
    else if (n.effect) location.reload();
  }
  function mountInput(n) {
    input = document.createElement('input');
    input.className = 'name-input';
    input.autocomplete = 'off';
    input.maxLength = 30;
    input.placeholder = 'Имя или прозвище';
    input.setAttribute('aria-label', 'Имя или прозвище');
    input.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    style(input,{ left:n.x+7+'px', top:n.y+5+'px', width:n.w-14+'px', height:n.h-10+'px', color:themes[theme].ink, background:themes[theme].panel });
    main.append(input);
  }
  const dataForView = data ? { ...data, assignmentState: data.assignment ?? 'none' } : {};
  if (data?.completed) dataForView.resume = null;
  const allNodes = make(theme, view, screen, dataForView);
  allNodes.forEach(n => {
    if (n.input && !staticPreview) { mountInput(n); return; }
    const tag = n.kind === 'hit' ? (n.to && !n.submit ? 'a' : 'button') : 'div';
    const layer = document.createElement(tag);
    style(layer, { left: n.x + 'px', top: n.y + 'px', width: n.w + 'px', height: n.h + 'px' });
    layer.className = n.kind;
    if (n.kind === 'rect') {
      style(layer, { background:n.fill ?? 'transparent', borderRadius:n.r+'px', border:n.border ? '1px solid '+n.border : 'none', boxShadow:n.shadow ? '0 4px 11px #38292120' : 'none' });
    } else if (n.kind === 'text') {
      layer.textContent = n.value;
      style(layer, { fontSize:n.size+'px', fontWeight:n.weight, color:n.color, textAlign:n.align??'left', lineHeight:(n.leading??n.size*1.15)+'px', fontFamily:n.arabic ? 'Naskh, serif' : n.serif ? 'Georgia, serif' : 'Inter, sans-serif', whiteSpace:n.wrap ? 'pre-line' : 'pre'});
      if (n.arabic) layer.lang = 'ar';
    } else if (n.kind === 'icon') {
      layer.innerHTML = svg(n.name, n.color);
    } else if (n.kind === 'art') {
      const img = document.createElement('img');
      img.src = `assets/${n.asset}.jpg`;
      img.alt = '';
      img.draggable = false;
      img.style.objectPosition = `${n.focus*100}% 50%`;
      layer.append(img);
      layer.style.borderRadius = n.corners ? n.corners.map(radius => radius + 'px').join(' ') : n.r+'px';
    } else if (n.kind === 'shade') {
      style(layer, {borderRadius:n.r+'px',background:`linear-gradient(90deg, ${n.fill}f7 0%, ${n.fill}ee 35%, ${n.fill}95 52%, ${n.fill}00 71%)`});
    } else {
      layer.setAttribute('aria-label', n.name);
      if (!(n.to || n.audio || n.effect || n.submit)) return;
      if (tag === 'a') layer.href = href(n.to);
      let wasDragged = false;
      layer.addEventListener('click', event => {
        if (wasDragged) { event.preventDefault(); return; }
        if (n.submit && staticPreview) return n.to ? go(n.to) : null;
        invoke(event, n);
      });
      if (n.drag) {
        layer.classList.add('draggable');
        layer.draggable = false;
        let start;
        layer.addEventListener('pointerdown', e => {
          if (e.button !== 0) return;
          start = [e.clientX, e.clientY];
          wasDragged = false;
          layer.setPointerCapture(e.pointerId);
        });
        layer.addEventListener('pointerup', e => {
          if (!start) return;
          if (Math.hypot(e.clientX-start[0], e.clientY-start[1]) > 18) {
            wasDragged = true;
            const bounds = main.getBoundingClientRect();
            const x = (e.clientX - bounds.left) * width / bounds.width;
            const y = (e.clientY - bounds.top) * height / bounds.height;
            const [targetX, targetY, radius] = n.drop;
            if (Math.hypot(x-targetX, y-targetY) <= radius) invoke(e,n);
            else go(n.retry);
          }
          start = undefined;
        });
        layer.addEventListener('pointercancel', () => { start = undefined; });
      }
    }
    if (n.kind !== 'text' && n.kind !== 'hit') layer.setAttribute('aria-hidden', 'true');
    main.append(layer);
  });
  if (screen === 'intro' && input) {
    const next = main.querySelector('[aria-label="Далее"]');
    next.disabled = true;
    input.addEventListener('input', () => {
      next.disabled = !input.value.trim();
      const button = allNodes.find(n => n.kind === 'rect' && n.name === 'Далее');
      const bg = [...main.querySelectorAll('.rect')].find(el => parseInt(el.style.top,10) === button.y);
      bg.style.background = next.disabled ? themes[theme].soft : themes[theme].primary;
      const label = [...main.querySelectorAll('.text')].find(el => el.textContent === 'Далее');
      label.style.color = next.disabled ? themes[theme].ink : themes[theme].onPrimary;
    });
  }
  const resize = () => {
    const scale = png ? 1 : Math.min(innerWidth/width,1);
    const shell = document.querySelector('.shell');
    shell.style.width = width*scale+'px';
    shell.style.height = height*scale+'px';
    main.style.transform = `scale(${scale})`;
  };
  resize();
  window.addEventListener('resize',resize);
})();
