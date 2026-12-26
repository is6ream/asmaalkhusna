// Run from the frontend directory: node tests/webview.mjs
import { build } from 'vite';
import { chromium, webkit } from 'playwright';
// Replace only the test build's entry render; keep application styles and actual screens.
const fixture = {
  name: 'offline-world', enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/main.tsx')) return;
    const entry = code.indexOf('createRoot(document.');
    if (entry < 0) throw Error('Missing app entry');
    return code.slice(0, entry) + `
      import './isles/isles.css';
      import { World } from './isles/core';
      import { Chart } from './isles/Chart';
      import { Journey } from './isles/Journey';
      const energy = { hearts: 5 };
      const book = { recordings: {}, dua: {}, name: { title: 'Ар-Рахман', meaning: 'Милостивый',
        arabic: 'الرحمن', explanation: 'Тестовая строка для проверки переноса текста на небольших экранах.' } };
      const game = { get: async path => path.endsWith('energy') ? energy : book,
        write: async () => ({ id:'test', kind:'lesson', scene:'intro', version:1, peopleVisible:true, options:[] }) };
      function Preview() {
        const [place, go] = useState('map');
        const world = { page:{place}, go, api:{game}, prefs:{}, session:{},
          map:{ energy, markers:[], completed: +location.search.includes('repeat'),
            chapters:[{number:1, completed: +location.search.includes('repeat'), title:'Сады в облаках'}] } };
        return <main className="is-world"><World.Provider value={world}>
          {place === 'map' ? <Chart/> : <Journey/>}
        </World.Provider></main>;
      }
      createRoot(document.getElementById('root')!).render(location.hash === '#map' ? <Preview/> : <App/>);`;
  },
};

const browser = process.env.IS_BROWSER === 'webkit'
  ? await webkit.launch()
  : await chromium.launch({ channel: process.env.IS_BROWSER || 'msedge', args: ['--disable-background-networking'] });
try {
  for (const mode of ['islands', 'platform']) {
    const { output } = await build({
      configFile: false, envFile: false, mode, logLevel: 'error',
      plugins: mode === 'islands' ? [fixture] : [],
      define: { __ISLANDS__: mode === 'islands', __PLATFORM__: mode === 'platform' },
      build: { write: false, minify: false },
    });
    const sizes = [[320,568,2], [375,615,3], [430,932,3], [1280,800,1]];
    if (mode === 'islands') sizes.push(
      [384,590,1,'tdesktop'], [360,640,2,'android', 'decline'], [360,800,3,'android_x','legacy'],
      [390,844,3,'ios'], [393,852,3,'ios','expanded'], [412,915,3,'android'], [440,956,3,'ios'],
      [360,880,2.625,'android','legacy'], [320,640,2,'android'], [428,700,3,'ios']);
    for (const [width, height, dpr, platform, variant] of sizes) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr,
        isMobile: width < 600, serviceWorkers: 'block' });
      if (platform) await page.addInitScript(({platform, variant}) => {
        window.TelegramWebviewProxy = {};
        const calls = window.launchCalls = [];
        window.Telegram = { WebApp: {
          platform, isFullscreen: variant === 'expanded',
          isVersionAtLeast: version => variant !== 'legacy' || Number(version) < 8,
          ready: () => calls.push('ready'), expand: () => calls.push('expand'),
          requestFullscreen() {
            calls.push('fullscreen');
            if (variant === 'decline') throw new Error('not supported');
          },
        }};
      }, {platform, variant});
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== 'https://app.invalid') return route.abort();
        const name = url.pathname.slice(1) || 'index.html';
        const file = output.find(f => f.fileName === name);
        if (file) return route.fulfill({ body: file.code ?? file.source, contentType:
          name.endsWith('.js') ? 'application/javascript' : name.endsWith('.css') ? 'text/css' : 'text/html' });
        if (/^art\/[\w./-]+$/.test(name) && !name.includes('..')) {
          return route.fulfill({ path: `public/${name}` });
        }
        return route.abort();
      });
      page.on('pageerror', e => { console.error(e.message); process.exitCode = 1; });
      page.setDefaultTimeout(5000);
      async function check(screen, selector) {
        await page.waitForSelector(selector);
        const fullscreen = platform && platform !== 'tdesktop' && !['decline','legacy'].includes(variant);
        const request = platform && platform !== 'tdesktop' && !['legacy','expanded'].includes(variant);
        const expected = request ? 'expand,fullscreen,ready' : 'expand,ready';
        const viewports = [[width,height], [width,height === 568 ? 715 : 568]];
        if (screen === 'map' && width <= 440) viewports.push([height,width]);
        viewports.push([width,height]);
        for (const [w,h] of viewports) {
          await page.setViewportSize({width:w, height:h});
          const inset = fullscreen && h === height;
          const result = await page.evaluate(async ({selector, inset}) => {
            const root = document.documentElement;
            if (window.launchCalls) {
              root.style.setProperty('--tg-viewport-stable-height', innerHeight + 'px');
              root.style.setProperty('--tg-safe-area-inset-top', inset ? '47px' : '0px');
              root.style.setProperty('--tg-content-safe-area-inset-top', inset ? '44px' : '0px');
              root.style.setProperty('--tg-safe-area-inset-bottom', inset ? '34px' : '0px');
            }
            const art = document.querySelector(selector);
            const css = getComputedStyle(art);
            const img = art instanceof HTMLImageElement ? art : new Image();
            if (img !== art) img.src = css.backgroundImage.slice(5,-2);
            await img.decode();
            await document.fonts.ready;
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            const {width:w, height:h, bottom} = art.getBoundingClientRect();
            const x = w * devicePixelRatio / img.naturalWidth;
            const y = h * devicePixelRatio / img.naturalHeight;
            const world = document.querySelector('.is-world')?.getBoundingClientRect();
            const badInsets = world && (Math.abs(world.top - (inset ? 91 : 0)) > .5 ||
              Math.abs(world.bottom - innerHeight + (inset ? 34 : 0)) > .5);
            const distorted = art.matches('.is-painting') && Math.abs(w - h * img.naturalWidth / img.naturalHeight) > 1;
            const misses = [...document.querySelectorAll('main button')].filter(b => {
              const r = b.getBoundingClientRect();
              return r.width && (!b.closest('.is-scroll') || b.closest('.is-first')) &&
                (r.top < (inset ? 91 : 0) || r.bottom > innerHeight - (inset ? 34 : 0) || r.left < 0 || r.right > innerWidth ||
                !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
            }).map(b => b.className || b.innerText);
            return { misses, badInsets, distorted, launch:window.launchCalls?.join(), dx:root.scrollWidth-innerWidth, dy:root.scrollHeight-innerHeight,
              scale:visualViewport.scale, density:devicePixelRatio, bottom, viewport:innerHeight,
              size:`${img.naturalWidth}x${img.naturalHeight}->${w}x${h}`,
              fit:img === art ? css.objectFit : css.backgroundSize, factor:Math.max(x,y) };
          }, { selector, inset });
          const {misses,dx,dy,scale,density,bottom,viewport,size,fit,factor} = result;
          // cover uses max(width ratio, height ratio), not the visible cropped area.
          const blurredCover = ['platform', 'islands'].includes(screen) && fit === 'cover' && factor > 1.001;
          if (result.badInsets || result.distorted || (platform && result.launch !== expected) ||
              blurredCover || misses.length || dx || dy || scale !== 1 || density !== dpr || viewport !== h || (screen !== 'map' && bottom > h+1)) {
            console.error('FAIL',screen,w,h,JSON.stringify(result)); process.exitCode = 1;
          }
          if (h === height && !printed) console.log(screen,width,h,dpr,size,fit,factor.toFixed(3));
          if (h === height && !printed && process.env.IS_SHOTS && platform) {
            await page.screenshot({path: `${process.env.IS_SHOTS}/tg-${screen}-${width}.png`, scale:'css'});
          }
          if (w !== width && process.env.IS_SHOTS) {
            await page.screenshot({path: `${process.env.IS_SHOTS}/landscape-${w}.png`, scale:'css'});
          }
          printed = true;
        }
      }
      let printed = false;
      await page.goto('https://app.invalid/');
      await check(mode, mode === 'platform' ? '.library-welcome-art' : '.azure-setup-art');
      if (mode === 'islands') {
        const completed = platform === 'tdesktop';
        await page.goto('https://app.invalid/?' + (completed ? 'repeat' : 'preview') + '#map');
        printed = false;
        await check('map','.is-painting');
        await page.locator('.is-play').click();
        if (completed) await page.getByText('Пройти урок ещё раз').click();
        printed = false;
        await check('intro','.scene-intro');
      }
      await page.close();
    }
  }
} finally { await browser.close(); }
