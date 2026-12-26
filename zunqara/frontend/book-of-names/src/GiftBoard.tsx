import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { asset, gameScene, toy, type Gift, type Point, type ThemePreference } from './lesson-scenes';
import './gift-board.css';

type Box = Point & { w: number; h: number };
const styleBox = (p: Box): CSSProperties => ({
  left: p.x + '%', top: p.y + '%', width: p.w + '%', height: p.h + '%',
});
const bounded = (n: number) => Math.max(0, Math.min(100, n));
const contains = (p: Point, target: Box) =>
  Math.hypot((p.x - target.x) / (target.w / 2), (p.y - target.y) / (target.h / 2)) <= 1;

export function GiftBoard({ gift, preference, complete = false, busy = false, onFind, onMiss, onSelect }: {
  gift: Gift; preference: ThemePreference; complete?: boolean; busy?: boolean;
  onFind?: () => void | Promise<void>; onMiss?: () => void; onSelect?: () => void;
}) {
  const scene = gameScene(gift, preference);
  const { start, goal, finish, kind } = scene;
  const board = useRef<HTMLDivElement>(null);
  const source = useRef<HTMLButtonElement>(null);
  const target = useRef<HTMLButtonElement>(null);
  const gesture = useRef<{ id: number; origin: Point; offset: Point; moving: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const committed = useRef(false);
  const [position, setPosition] = useState<Point>();
  const [selected, select] = useState(false);
  const [near, setNear] = useState(false);
  const [landed, setLanded] = useState(false);
  const success = complete || landed;
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function point(event: PointerEvent): Point {
    const b = board.current!.getBoundingClientRect();
    return { x: (event.clientX - b.left) * 100 / b.width, y: (event.clientY - b.top) * 100 / b.height };
  }
  function reset() {
    gesture.current = null;
    select(false);
    setNear(false);
    setPosition(undefined);
  }
  function place() {
    if (busy || complete || committed.current || !onFind) return;
    committed.current = true;
    gesture.current = null;
    setLanded(true);
    timer.current = window.setTimeout(async () => {
      try { await onFind(); }
      finally {
        committed.current = false;
        setLanded(false);
        reset();
      }
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 100 : 640);
  }
  function down(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || busy || success || gesture.current) return;
    onSelect?.();
    const origin = point(event);
    gesture.current = { id: event.pointerId, origin, offset: { x: start.x - origin.x, y: start.y - origin.y }, moving: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    select(true);
  }
  function update(event: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    const p = point(event);
    if (Math.hypot(p.x - drag.origin.x, p.y - drag.origin.y) > 2) drag.moving = true;
    if (!drag.moving) return;
    const next = { x: bounded(p.x + drag.offset.x), y: bounded(p.y + drag.offset.y) };
    setPosition(next);
    const hit = contains(p, goal) || contains(next, goal);
    setNear(hit);
    return hit;
  }
  function up(event: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    const hit = update(event);
    gesture.current = null;
    if (!drag.moving) return;
    if (hit) place();
    else { reset(); onMiss?.(); }
  }
  let sprite = success ? finish : { ...start, ...position };
  if (kind === 'cover' && position && !success) {
    const height = Math.max(start.h, Math.min(finish.h, start.h + start.y - position.y));
    sprite = { ...start, h: height, y: start.y - (height - start.h) / 2 };
  }

  const hugging = success && kind === 'embrace';
  return <>
    <div ref={board} className="game-art play-board" data-kind={kind}
      data-selected={selected && !success} data-near={near && !success} data-placed={success}
      onKeyDown={event => {
        if (event.key === 'Escape' && !success) { reset(); source.current?.focus(); }
      }}>
      <img className="play-backdrop" src={hugging ? asset(preference, 'hug') : scene.background} alt="" draggable={false} />
      {success && kind === 'water' && <img className={'play-backdrop play-growth ' + preference.theme + '-plant'} alt=""
        src={scene.background} draggable={false} />}
      {scene.outline && !success && <svg className="play-outline" viewBox="0 0 100 100" aria-hidden="true">
        <path d={scene.outline} vectorEffect="non-scaling-stroke" />
      </svg>}
      {scene.targetSprite && !hugging && <img alt="" className="play-mother play-layer"
        style={styleBox(goal)} src={toy(scene.targetSprite)} draggable={false} />}
      {!complete && <button ref={target} type="button" className="play-target play-layer"
        style={styleBox(goal)} aria-label={scene.destination} disabled={!selected || busy || success}
        onClick={place} onFocus={() => setNear(true)} onBlur={() => setNear(false)} />}
      {!hugging && !(complete && ['water','pet','pour'].includes(kind)) && (
        complete ? <img alt="" className="play-final-object play-layer" style={styleBox(sprite)} src={toy(scene.sprite)} /> :
        <button ref={source} className="play-object play-layer" type="button" style={styleBox(sprite)}
          disabled={busy || success} aria-label={scene.subject} aria-pressed={selected}
          onPointerDown={down} onPointerMove={update} onPointerUp={up}
          onLostPointerCapture={event => { if (gesture.current?.id === event.pointerId) reset(); }}
          onPointerCancel={event => { if (gesture.current?.id === event.pointerId) reset(); }}
          onClick={event => {
            // Native keyboard/assistive activation has no pointer sequence.
            if (event.detail === 0 && !committed.current) { onSelect?.(); select(true); requestAnimationFrame(() => target.current?.focus()); }
          }}>
          <img src={toy(scene.sprite)} alt="" draggable={false} />
        </button>
      )}
      {success && kind === 'basket' && <img alt="" className={'play-backdrop basket-lip ' + preference.theme + '-lip'}
        src={scene.background} draggable={false} />}
      {success && kind === 'pour' && <span className={'play-water-surface ' + preference.theme + '-water'} />}
      {success && kind === 'water' && <div className="play-shower" aria-hidden="true"><i /><i /><i /></div>}
      {success && ['embrace','pet'].includes(kind) && <div className="play-hearts" aria-hidden="true">♥ <span>♥</span></div>}
    </div>
    {!complete && <div className="panel play-instruction">
      <h2>{scene.instruction}</h2>
      {selected && !position && !success && <small role="status">Можно коснуться цели · {scene.destination}</small>}
    </div>}
  </>;
}
