(() => {
  const { width, height, themes, visibility, labels, make, svg } = Kids;
  const params = new URLSearchParams(location.search);
  const theme = Object.hasOwn(themes, params.get('theme')) ? params.get('theme') : 'paper';
  const previewOnly = params.has('png');
  const requestedScreen = params.get('screen');
  const settingsScreen = /^settings-(map|lesson|game|found)$/.test(requestedScreen);
  const screen = settingsScreen || Object.hasOwn(labels, requestedScreen) ? requestedScreen : 'map';
  const saved = () => {
    try { return localStorage.getItem('zungara-child-illustrations'); } catch { return null; }
  };
  const view = (params.get('view') ?? (previewOnly ? null : saved())) === 'off' ? 'off' : 'on';
  if (!previewOnly && params.has('view')) {
    try { localStorage.setItem('zungara-child-illustrations', view); } catch { /* The URL retains the preference. */ }
  }
  const root = document.querySelector('.phone');
  if (previewOnly) document.body.classList.add('png');
  root.style.background = themes[theme].page;
  root.setAttribute('aria-label', `${themes[theme].title}. ${settingsScreen ? 'Настройки' : labels[screen]}. ${visibility[view]}`);
  const style = (element, values) => Object.assign(element.style, values);
  const route = id => {
    const [theme, view, screen] = id.split('/');
    return '?' + new URLSearchParams({ theme, view, screen });
  };
  function speak(line) {
    if (!window.speechSynthesis) return;
    const speech = new SpeechSynthesisUtterance(line);
    speech.lang = line.startsWith('الر') ? 'ar' : 'ru-RU';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(speech);
  }
  make(theme, view, screen).forEach(n => {
    const layer = document.createElement(n.kind === 'hit' ? (n.to ? 'a' : 'button') : 'div');
    style(layer, { left: n.x + 'px', top: n.y + 'px', width: n.w + 'px', height: n.h + 'px' });
    layer.className = n.kind;
    if (n.kind === 'rect') {
      style(layer, { background: n.fill ?? 'transparent', borderRadius: n.r + 'px', border: n.border ? '1px solid ' + n.border : 'none', boxShadow: n.shadow ? '0 4px 11px #38292120' : 'none' });
    } else if (n.kind === 'text') {
      layer.textContent = n.value;
      style(layer, { fontSize: n.size + 'px', fontWeight: n.weight, color: n.color, textAlign: n.align ?? 'left', lineHeight: (n.leading ?? n.size * 1.15) + 'px', fontFamily: n.arabic ? 'Naskh, serif' : n.serif ? 'Georgia, serif' : 'Inter, sans-serif' });
      if (n.arabic) layer.lang = 'ar';
    } else if (n.kind === 'icon') {
      layer.innerHTML = svg(n.name, n.color);
    } else if (n.kind === 'art') {
      const picture = document.createElement('img');
      picture.src = `assets/${n.asset}.jpg`;
      picture.alt = '';
      picture.draggable = false;
      picture.style.objectPosition = `${n.focus * 100}% 50%`;
      layer.append(picture);
      layer.style.borderRadius = n.corners ? n.corners.map(radius => radius + 'px').join(' ') : n.r + 'px';
    } else if (n.kind === 'shade') {
      style(layer, { borderRadius: n.r + 'px', background: `linear-gradient(90deg, ${n.fill}f7 0%, ${n.fill}ee 35%, ${n.fill}95 52%, ${n.fill}00 71%)` });
    } else {
      layer.setAttribute('aria-label', n.name);
      if (n.to) layer.href = route(n.to);
      if (n.audio) layer.addEventListener('click', () => speak(n.audio));
      if (n.drag) {
        layer.classList.add('draggable');
        let start;
        layer.addEventListener('pointerdown', event => {
          start = event.clientY;
          layer.setPointerCapture(event.pointerId);
        });
        layer.addEventListener('pointerup', event => {
          if (start !== undefined && event.clientY - start > 20) location.href = layer.href;
          start = undefined;
        });
        layer.addEventListener('pointercancel', () => { start = undefined; });
      }
    }
    if (n.kind === 'art' || n.kind === 'icon' || n.kind === 'rect' || n.kind === 'shade') layer.setAttribute('aria-hidden', 'true');
    root.append(layer);
  });
  const resize = () => {
    const scale = previewOnly ? 1 : Math.min(innerWidth / width, 1);
    const shell = document.querySelector('.shell');
    shell.style.width = width * scale + 'px';
    shell.style.height = height * scale + 'px';
    root.style.transform = `scale(${scale})`;
  };
  resize();
  window.addEventListener('resize', resize);
})();
