import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';

function offlineWorker(platform) {
  const root = new URL('./', import.meta.url);
  return {
    name: 'book-of-names-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      const artwork = readdirSync(new URL('public/art/', root))
        .filter(name => /^(?:(?:paper|garden)-(?:on|off)-|adult-).+\.jpg$/.test(name) || name.endsWith('.ttf'))
        .sort();
      artwork.push('garden-sunny-trail.webp', 'paper-bookmarks.webp');
      artwork.push(...readdirSync(new URL('public/art/play/', root)).sort().map(file => 'play/' + file));
      artwork.push(...readdirSync(new URL('public/art/rewards/', root)).sort().map(file => 'rewards/' + file));
      if (platform) {
        artwork.push(...readdirSync(new URL('public/art/platform/', root)).sort().map(file => 'platform/' + file));
      }
      const worker = readFileSync(new URL('offline-worker.js', root), 'utf8');
      const hash = createHash('sha256').update(worker).update(readFileSync(new URL('index.html', root)));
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
  return {
    plugins: [offlineWorker(platform)],
    define: { __PLATFORM__: JSON.stringify(platform) },
    build: { outDir: platform ? 'dist-platform' : 'dist' },
    server: { port, strictPort: true, proxy },
    preview: { port, strictPort: true, proxy },
  };
});
