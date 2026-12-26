import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';

function artworkFiles(directory, prefix = '') {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? artworkFiles(new URL(entry.name + '/', directory), prefix + entry.name + '/') :
      entry.isFile() ? [prefix + entry.name] : []);
}

function offlineWorker(platform, identity, islands) {
  const root = new URL('./', import.meta.url);
  return {
    name: 'book-of-names-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      let artwork = readdirSync(new URL('public/art/', root))
        .filter(name => /^(?:(?:paper|garden)-(?:on|off)-|adult-).+\.jpg$/.test(name) ||
          /^theme-(?:paper|garden)-(?:on|off)-\d+\.webp$/.test(name) || name.endsWith('.ttf'))
        .sort();
      artwork.push('garden-sunny-trail.webp', 'paper-bookmarks.webp');
      artwork.push(...readdirSync(new URL('public/art/play/', root)).sort().map(file => 'play/' + file));
      artwork.push(...readdirSync(new URL('public/art/rewards/', root)).sort().map(file => 'rewards/' + file));
      if (islands) {
        // Precache the route and lesson only. Online-only pages such as the shop
        // and friends don't need a second set of illustrations on the device.
        artwork = artwork.filter(name => name.startsWith('adult-') || name.endsWith('.ttf'));
        const lessonArt = /^(?:(?:1|6|7|8|9|10|14|15|18|19|20|21|25|28|47|51)\.jpg|(?:lost|ruby)\.webp|Nunito-800\.woff2|(?:a[3-7]|isles|pins|sprout)\.webp)$/;
        artwork.push('play/apple.webp', 'play/thanks-spinning-top.webp', 'play/thanks-sun.webp');
        artwork.push(...artworkFiles(new URL('public/art/isles/', root)).filter(name => lessonArt.test(name))
          .sort().map(name => 'isles/' + name));
      }
      if (platform) {
        artwork.push(...artworkFiles(new URL('public/art/platform/', root), 'platform/').sort());
      }
      const worker = readFileSync(new URL('offline-worker.js', root), 'utf8');
      const hash = createHash('sha256').update(worker).update(readFileSync(new URL('index.html', root))).update(JSON.stringify(identity));
      for (const name of artwork) hash.update(readFileSync(new URL('public/art/' + name, root)));
      const builds = Object.keys(bundle).filter(name => /\.(js|css)$/.test(name)).sort();
      hash.update(JSON.stringify(builds));
      const assets = ['/index.html', ...builds.map(name => '/' + name), ...artwork.map(name => '/art/' + name)];
      this.emitFile({
        type: 'asset',
        fileName: 'offline-worker.js',
        source: 'const build = ' + JSON.stringify(hash.digest('hex').slice(0, 20)) +
          ';\nconst appAssets = ' + JSON.stringify(assets) + ';\n' + worker,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const { ZUNGARA_API = 'http://127.0.0.1:8087' } = loadEnv(mode, process.cwd(), 'ZUNGARA_');
  const proxy = { '/api/v1': { target: ZUNGARA_API }, '/media/lessons': { target: ZUNGARA_API } };
  const platform = mode === 'platform';
  const port = platform ? 4178 : 4173;
  const identity = platform
    ? {
      title: 'Zungara — семейное обучение',
      description: 'Курсы для детей и взрослых, игровые уроки и семейный дневник.',
      color: '#f5f6ef',
    }
    : {
      title: 'Книга имён — Имена Аллаха',
      description: 'Изучайте имена Аллаха с историями и играми для детей, уроками и цитатником для взрослых.',
      color: '#e9f1f8',
    };
  return {
    plugins: [
      {
        name: 'application-metadata',
        transformIndexHtml() {
          return [
            { tag: 'title', children: identity.title, injectTo: 'head' },
            { tag: 'meta', attrs: { name: 'theme-color', content: identity.color } },
            { tag: 'meta', attrs: { name: 'description', content: identity.description } },
            { tag: 'meta', attrs: { property: 'og:title', content: identity.title } },
            { tag: 'meta', attrs: { property: 'og:description', content: identity.description } },
          ];
        },
      },
      offlineWorker(platform, identity, mode === 'islands'),
    ],
    define: { __PLATFORM__: JSON.stringify(platform), __ISLANDS__: JSON.stringify(mode === 'islands') },
    build: { outDir: platform ? 'dist-platform' : 'dist' },
    server: { port, strictPort: true, proxy },
    preview: { port, strictPort: true, proxy },
  };
});
