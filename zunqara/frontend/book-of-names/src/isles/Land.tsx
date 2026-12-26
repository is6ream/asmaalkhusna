import { useLayoutEffect, useRef } from 'react';
import { art } from './core';
export const titles = {
  house: 'Дом',
  aircraft: 'Летательный аппарат',
  pool: 'Бассейн',
  island: 'Остров',
  landscape: 'Ландшафт',
};
export type Branch = keyof typeof titles;
export type Levels = Record<Branch, number>;
export const branches = Object.keys(titles) as Branch[];
export const variants = {
  house: [
    'Первый дом',
    'Дом с огоньками',
    'Дом с пристройкой',
    'Дом с балконом',
    'Дом с башнями',
    'Небесный дворец',
  ],
  aircraft: [
    'Свободное небо',
    'Воздушный шар',
    'Дирижабль',
    'Алый дирижабль',
    'Летучий корабль',
    'Золотой фрегат',
  ],
  pool: [
    'Свободная лужайка',
    'Круглый бассейн',
    'Мозаичный бассейн',
    'Каменный водопад',
    'Горка и водопад',
    'Аквапарк',
  ],
  island: [
    'Первый остров',
    'Камни по краям',
    'Каменный бортик',
    'Первый водопад',
    'Сияющие кристаллы',
    'Два водопада',
  ],
  landscape: [
    'Зелёная трава',
    'Солнечная клумба',
    'Пышный цветник',
    'Яблоня',
    'Яблоня с фонариками',
    'Цветущий сад',
  ],
};
const files = { house: 'houses', aircraft: 'air', pool: 'pools', island: 'lands', landscape: 'garden' };
const cut = {
  house: [
    [85, 66, 430, 424],
    [594, 65, 939, 428],
    [1055, 65, 1484, 428],
    [44, 560, 443, 971],
    [551, 538, 969, 971],
    [1031, 504, 1525, 975],
  ],
  aircraft: [
    [85, 78, 443, 449],
    [611, 26, 921, 476],
    [1068, 109, 1491, 439],
    [34, 609, 482, 963],
    [538, 538, 993, 969],
    [1046, 511, 1511, 985],
  ],
  pool: [
    [41, 143, 468, 386],
    [525, 110, 979, 405],
    [1021, 91, 1506, 400],
    [20, 522, 478, 901],
    [506, 488, 984, 906],
    [1010, 457, 1515, 917],
  ],
  island: [
    [9, 38, 545, 420],
    [571, 38, 1103, 420],
    [8, 475, 551, 879],
    [570, 475, 1104, 879],
    [10, 917, 554, 1374],
    [566, 917, 1114, 1380],
  ],
  landscape: [
    [56, 144, 423, 401],
    [524, 35, 926, 414],
    [1060, 13, 1437, 425],
    [20, 466, 404, 964],
    [418, 440, 936, 968],
    [940, 433, 1523, 978],
  ],
};
export function Tile({
  kind,
  level,
  size,
  cap = size,
}: {
  kind: Branch;
  level: number;
  size: number;
  cap?: number;
}) {
  const n = kind === 'pool' || kind === 'landscape' ? [0, 0, 1, 2, 4, 5][level] : level;
  const [x, y, r, d] = cut[kind][n],
    s = Math.min(size / (r - x), cap / (d - y));
  return (
    <i
      style={{
        position: 'relative',
        display: 'inline-block',
        flexShrink: 0,
        overflow: 'hidden',
        width: (r - x) * s,
        height: (d - y) * s,
      }}
    >
      <img
        draggable={false}
        alt=""
        src={art(files[kind] + '.webp')}
        style={{
          position: 'absolute',
          maxWidth: 'none',
          width: (kind === 'island' ? 1122 : 1536) * s,
          left: -x * s,
          top: -y * s,
        }}
      />
    </i>
  );
}
export function Coin({ value, size = 22 }: { value?: number; size?: number }) {
  return (
    <span className="is-cash">
      <Tile kind="aircraft" level={0} size={size} />
      {value}
    </span>
  );
}
export function Land({ levels: l }: { levels: Levels }) {
  const plot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = plot.current!;
    const resize = () => {
      box.style.transform = 'scale(' + box.parentElement!.clientWidth / 390 + ')';
    };
    const observer = new ResizeObserver(resize);
    observer.observe(box.parentElement!);
    resize();
    return () => observer.disconnect();
  }, []);
  const wide = [285, 301, 316, 329, 339, 348][l.island];
  function piece(kind: Branch, x: number, y: number, width: number, cap: number) {
    return (
      <div className={'is-piece part-' + kind} style={{ left: x, top: y }}>
        <Tile kind={kind} level={l[kind]} size={width} cap={cap} />
      </div>
    );
  }
  return (
    <div className="is-plot" aria-hidden="true">
      <div ref={plot} className="is-land">
        {piece('island', 195, 190 - wide * 0.23, wide, 310)}
        <div className="is-stones" />
        {piece('house', 195, 190, [121, 131, 152, 152, 170, 181][l.house], 163)}
        {!!l.landscape &&
          piece('landscape', 195 - wide * 0.302, 224, [0, 57, 74, 96, 109, 121][l.landscape], 106)}
        {!!l.pool && piece('pool', 195 + wide * 0.269, 236, [0, 84, 93, 104, 111, 118][l.pool], 89)}
        {!!l.aircraft &&
          piece('aircraft', 317, l.aircraft === 1 ? 116 : 111, [0, 63, 79, 91, 97, 102][l.aircraft], 98)}
      </div>
    </div>
  );
}
