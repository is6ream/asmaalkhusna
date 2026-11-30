import { copyFile, mkdir } from 'node:fs/promises';

const source = new URL('../', import.meta.url);
const output = new URL('./dist/zungara/', import.meta.url);
const pages = [
  ['Zungara — вход.html', 'index.html'],
  ['Zungara — взрослый макет.html'],
  ['Zungara — макет уроков.html'],
];

// The standalone mockups also resolve images from paths assembled at runtime.
const assets = [
  'assets/zungara-entry.js',
  ...[
    'Montserrat-Variable.ttf', 'NotoNaskhArabic-Regular.ttf',
    'OFL-Montserrat.txt', 'OFL-NotoNaskhArabic.txt',
  ].map(file => `assets/zungara-kids/${file}`),
  ...[
    'emblem.webp', 'favicon.png', 'home.webp', 'report.webp', 'reward.webp', 'world.webp',
    'characters/adam.webp', 'characters/alia.webp', 'characters/bird.webp',
    'characters/motion/scene.css', 'characters/motion/scene.js',
    'characters/motion/adam.webp', 'characters/motion/alia.webp', 'characters/motion/bird.webp',
    'characters/motion/adam-rest.webp', 'characters/motion/adam-rig.webp',
    'characters/motion/alia-rest.webp', 'characters/motion/alia-rig.webp',
    'characters/motion/bird-rest.webp', 'characters/motion/bird-rig.webp',
    'voices/adam.js',
    'route/everyday.webp', 'route/family.webp', 'route/horse.webp', 'route/kitten.webp',
    'route/nest.webp', 'route/repeat.webp', 'route/review.webp',
  ].map(file => `assets/zungara-sky/${file}`),
];

for (const [from, to = from] of [...pages, ...assets.map(file => [file])]) {
  const destination = new URL(to, output);
  await mkdir(new URL('./', destination), { recursive: true });
  await copyFile(new URL(from, source), destination);
}
