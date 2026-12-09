export type Theme = 'paper' | 'garden';
export type ThemePreference = { theme: Theme; people: boolean };

export const themeNames: Record<Theme, string> = { paper: 'Живая книга', garden: 'Сад после дождя' };
export const themeGuides: Record<Theme, string> = { paper: 'Алия', garden: 'Адам' };
export const asset = ({ theme, people }: ThemePreference, id: string) =>
  theme === 'garden' && id === 'map' ? '/art/garden-sunny-trail.webp' : `/art/${theme}-${people ? 'on' : 'off'}-${id}.jpg`;

export const scenes = {
  rain: { discovered: 'Дождь поит растения!' },
  apple: { discovered: 'У нас есть вкусная еда!' },
  hug: { discovered: 'С близкими тепло!' },
  cat: { discovered: 'О маленьких можно заботиться!' },
  bed: { discovered: 'У нас есть место для отдыха!' },
} as const;
export type Gift = keyof typeof scenes;
export const gifts = Object.keys(scenes) as Gift[];

export type Point = { x: number; y: number };
type Box = Point & { w: number; h: number };
export type GameScene = {
  kind: 'water' | 'basket' | 'embrace' | 'bench' | 'pet' | 'pour' | 'cover';
  background: string; instruction: string; subject: string; destination: string;
  sprite: string; start: Box; goal: Box; finish: Box; outline?: string; targetSprite?: string;
};
const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
export const toy = (id: string) => '/art/play/' + id + '.webp';

// Positions and silhouettes share a square coordinate system with the illustrated stage.
export function gameScene(gift: Gift, look: ThemePreference): GameScene {
  const paper = look.theme === 'paper';
  const location = (id: string) => '/art/play/' + look.theme + '-' + id + '.jpg';
  switch (gift) {
    case 'rain': return {
      kind: 'water', background: asset(look, 'game'), instruction: 'Потяни каплю к цветку',
      subject: 'Капля', destination: 'Цветок', sprite: 'drop', start: box(50, 41, 14, 17),
      goal: box(paper ? 50 : 55, 67, 35, 36), finish: box(paper ? 50 : 55, 62, 9, 11),
      outline: paper ?
        'M50 71 Q48 63 35 55 Q44 52 50 63 Q54 52 64 55 Q62 64 51 66 L51 69 Q65 67 69 71 L66 75 62 95 Q51 100 38 95 L34 75 31 71 Q35 68 49 69Z' :
        'M51 45 Q49 40 54 42 Q59 37 60 44 Q68 43 65 49 Q68 53 61 54 Q64 58 58 59 L56 64 Q64 55 71 56 Q66 64 59 65 Q68 64 71 67 L68 73 66 89 Q56 95 43 89 L40 71 39 67 Q43 64 52 65 Q46 58 37 58 Q42 53 52 59 L53 54 Q45 56 47 50 Q43 46 51 45Z',
    };
    case 'apple': return {
      kind: 'basket', background: location('orchard'), instruction: 'Положи яблоко в корзину',
      subject: 'Яблоко', destination: 'Корзина', sprite: 'apple', start: box(27, 24, 20, 23),
      goal: box(63, 69, 51, 43), finish: box(62, paper ? 67 : 63, 19, 20),
      outline: paper ?
        'M39 68 C40 54 45 40 60 39 C77 37 85 52 87 67 Q90 70 85 75 L82 88 Q64 100 43 89 L40 76 Q36 72 39 68Z' :
        'M39 62 C41 50 47 36 62 36 C78 34 84 48 87 61 Q92 64 87 72 L84 84 Q65 97 43 85 L40 72 Q37 68 39 62Z',
    };
    case 'hug': return look.people ? {
      kind: 'embrace', background: location('bench'), instruction: 'Подойди к маме и обними её',
      subject: paper ? 'Девочка' : 'Мальчик', destination: 'Мама', sprite: paper ? 'girl' : 'boy',
      start: box(21, 68, 34, 53), goal: box(72, 64, 49, 60), finish: box(54, 68, 32, 51),
      targetSprite: paper ? 'mother-paper' : 'mother-garden',
    } : {
      kind: 'bench', background: location('bench'), instruction: 'Расстели плед на скамейке',
      subject: 'Плед', destination: 'Скамейка', sprite: 'quilt', start: box(24, 86, 34, 20),
      goal: box(54, 61, 55, 33), finish: box(56, paper ? 66 : 62, 47, 26),
      outline: paper ? 'M27 65 L28 53 Q47 46 75 52 L76 62 82 62 82 84 78 85 77 75 32 75 31 86 27 85 27 75 26 73Z' :
        'M26 60 L28 47 Q52 42 75 48 L76 59 82 59 82 79 78 80 77 71 31 71 31 80 27 80 26 69Z',
    };
    case 'cat': return look.people ? {
      kind: 'pet', background: asset(look, 'cat'), instruction: 'Проведи щёткой по спинке кошки',
      subject: 'Мягкая щётка', destination: 'Кошка', sprite: 'brush', start: box(22, 26, 25, 24),
      goal: box(47, 57, 50, 32), finish: box(43, 51, 22, 20),
      outline: paper ? 'M12 60 Q14 43 38 40 L34 31 Q38 28 46 34 Q49 28 55 28 L60 19 Q65 16 67 28 Q77 34 71 44 Q68 51 61 53 L62 60 Q55 68 38 68 Q19 75 12 67Z' :
        'M11 67 Q11 44 39 45 L33 31 Q33 27 44 34 Q49 29 56 29 L61 18 Q66 16 68 29 Q76 34 72 47 Q70 52 63 57 L65 64 Q55 72 38 73 Q18 82 11 72Z',
    } : {
      kind: 'pour', background: location('bowl'), instruction: 'Поднеси кувшин и напои водой',
      subject: 'Кувшин', destination: 'Миска', sprite: 'jug', start: box(26, 29, 30, 27),
      goal: box(56, paper ? 72 : 65, 64, 34), finish: box(73, paper ? 49 : 44, 29, 26),
      outline: paper ? 'M23 64 C31 53 72 51 87 63 Q93 69 86 81 Q81 91 57 92 Q33 92 26 81 Q20 73 23 64Z' :
        'M22 55 C29 45 73 42 86 53 Q94 59 87 73 Q83 83 59 84 Q32 85 25 73 Q20 64 22 55Z',
    };
    case 'bed': return {
      kind: 'cover', background: location('bed'), instruction: 'Подтяни одеяло к подушке',
      subject: 'Одеяло', destination: 'Кровать', sprite: 'quilt', start: box(51, 77, 62, 20),
      goal: box(51, 49, 64, 35), finish: box(51, 62, 66, 45),
      outline: 'M28 49 Q30 43 35 43 L68 43 Q72 44 74 49 L83 75 Q75 70 51 71 Q27 70 18 76Z',
    };
  }
}

export const playHints: Record<GameScene['kind'], string> = {
  water: 'Возьми голубую каплю под облаком. Отпусти её над растением.',
  basket: 'Сними яблоко с ветки. Отпусти его, когда корзина подсветится.',
  embrace: 'Подведи ребёнка к раскрытым объятиям мамы.',
  bench: 'Потяни сложенный плед на сиденье скамейки.',
  pet: 'Возьми щётку и мягко проведи ею по спинке кошки.',
  pour: 'Донеси кувшин до миски и отпусти. Из него потечёт вода.',
  cover: 'Возьми одеяло у края кровати и потяни вверх до подушки.',
};
