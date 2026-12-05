import { useId, useState, type ReactNode } from 'react';
import type { ArtKey, Topping } from '../types';

/* Illustrated pizzas and menu items in the Sprint 1 style: deterministic, so every render matches. */

type Layer = 'blobs' | 'pepperoni' | 'sausage' | 'mushrooms' | 'onions' | 'olives' | 'peppers' | 'mozzarella' | 'tomato' | 'basil' | 'ham' | 'pineapple';

const PIZZA_LAYERS: Partial<Record<ArtKey, [Layer, number][]>> = {
  cheese: [['blobs', 9]],
  pepperoni: [['pepperoni', 12]],
  meatLovers: [['pepperoni', 8], ['sausage', 15]],
  veggie: [['peppers', 9], ['olives', 10], ['mushrooms', 5]],
  margherita: [['mozzarella', 7], ['tomato', 6], ['basil', 8]],
  hawaiian: [['ham', 12], ['pineapple', 11]],
};

const TOPPING_LAYER: Record<Topping, [Layer, number]> = {
  Cheese: ['blobs', 8],
  Pepperoni: ['pepperoni', 8],
  Sausage: ['sausage', 12],
  'Italian Sausage': ['sausage', 10],
  Bacon: ['ham', 9],
  Beef: ['sausage', 9],
  Chicken: ['ham', 8],
  Mushroom: ['mushrooms', 6],
  Onion: ['onions', 7],
  Pepper: ['peppers', 8],
  Olives: ['olives', 9],
  Pineapple: ['pineapple', 8],
  Jalapeño: ['peppers', 6],
};

export const isPizzaArt = (a: ArtKey) => a in PIZZA_LAYERS;

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scatter(seed: string, n: number, maxR: number, minDist: number, taken: [number, number][]) {
  const rand = rng(seed);
  const out: [number, number][] = [];
  for (let tries = 0; out.length < n && tries < n * 80; tries++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * maxR;
    const p: [number, number] = [100 + Math.cos(a) * r, 100 + Math.sin(a) * r];
    if ([...out, ...taken].every(([x, y]) => Math.hypot(x - p[0], y - p[1]) >= minDist)) out.push(p);
  }
  taken.push(...out);
  return { pts: out, rand };
}

function renderLayer(layer: Layer, n: number, seed: string, taken: [number, number][], ids: { pep: string }): ReactNode {
  const spacing: Record<Layer, number> = {
    blobs: 0, pepperoni: 22, sausage: 11, mushrooms: 16, onions: 12, olives: 11, peppers: 14,
    mozzarella: 20, tomato: 15, basil: 10, ham: 12, pineapple: 11,
  };
  const { pts, rand } = scatter(`${seed}-${layer}`, n, layer === 'blobs' ? 62 : 60, spacing[layer], layer === 'blobs' ? [] : taken);
  return pts.map(([x, y], i) => {
    const rot = Math.round(rand() * 360);
    const k = `${layer}-${i}`;
    switch (layer) {
      case 'blobs':
        return <circle key={k} cx={x} cy={y} r={8 + rand() * 9} fill="#fff6d6" opacity={0.45} />;
      case 'pepperoni':
        return (
          <g key={k}>
            <circle cx={x} cy={y + 1.5} r={11} fill="#000" opacity={0.12} />
            <circle cx={x} cy={y} r={11} fill={`url(#${ids.pep})`} />
            <circle cx={x - 3} cy={y - 3} r={1.3} fill="#5e0f0c" />
            <circle cx={x + 3.5} cy={y + 0.5} r={1.3} fill="#5e0f0c" />
            <circle cx={x - 0.5} cy={y + 4} r={1.1} fill="#5e0f0c" />
          </g>
        );
      case 'sausage':
        return (
          <g key={k}>
            <circle cx={x} cy={y} r={5.4} fill="#6e4426" />
            <circle cx={x - 1.6} cy={y - 1.6} r={2} fill="#9b6a43" />
          </g>
        );
      case 'mushrooms':
        return (
          <g key={k} transform={`rotate(${rot} ${x} ${y})`}>
            <path d={`M${x - 7} ${y} a7 6 0 0 1 14 0 z`} fill="#eadfcb" stroke="#b9a283" strokeWidth={1.2} />
            <rect x={x - 2.5} y={y} width={5} height={5} rx={1.5} fill="#eadfcb" stroke="#b9a283" strokeWidth={1.2} />
          </g>
        );
      case 'onions':
        return (
          <path key={k} transform={`rotate(${rot} ${x} ${y})`} d={`M${x - 6} ${y + 3} a7 7 0 0 1 12 0`} fill="none" stroke="#c39ad3" strokeWidth={2.2} strokeLinecap="round" />
        );
      case 'olives':
        return <circle key={k} cx={x} cy={y} r={4.2} fill="none" stroke="#1f1f1f" strokeWidth={2.4} />;
      case 'peppers':
        return (
          <path key={k} transform={`rotate(${rot} ${x} ${y})`} d={`M${x - 6} ${y} a6 6 0 1 1 6 6`} fill="none" stroke="#3f9b3a" strokeWidth={2.8} strokeLinecap="round" />
        );
      case 'mozzarella':
        return <circle key={k} cx={x} cy={y} r={9.5} fill="#fffaf0" stroke="#f1e6cc" strokeWidth={1} />;
      case 'tomato':
        return (
          <g key={k}>
            <circle cx={x} cy={y} r={7} fill="#e2493c" />
            <circle cx={x} cy={y} r={4.2} fill="#f07a62" />
          </g>
        );
      case 'basil':
        return <ellipse key={k} cx={x} cy={y} rx={5.5} ry={2.6} fill="#3d8b3d" transform={`rotate(${rot} ${x} ${y})`} />;
      case 'ham':
        return (
          <rect key={k} x={x - 5} y={y - 4} width={10} height={8} rx={2} fill="#f4a9b3" stroke="#e58b98" strokeWidth={1} transform={`rotate(${rot} ${x} ${y})`} />
        );
      case 'pineapple':
        return (
          <polygon key={k} points={`${x},${y - 6} ${x + 5.5},${y + 4} ${x - 5.5},${y + 4}`} fill="#f7d64a" stroke="#dcb32a" strokeWidth={1} transform={`rotate(${rot} ${x} ${y})`} />
        );
    }
  });
}

export function PizzaArt({ art, extras = [], size = 160, className }: { art: ArtKey; extras?: readonly Topping[]; size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const ids = { crust: `crust${uid}`, cheese: `cheese${uid}`, pep: `pep${uid}` };
  const base = PIZZA_LAYERS[art] ?? PIZZA_LAYERS.cheese!;
  const taken: [number, number][] = [];
  const extraLayers = extras.map((t) => TOPPING_LAYER[t]);
  // cheese blobs first, then the pizza's own toppings, then any extras on top
  const layers: [Layer, number][] = [
    ['blobs', 7],
    ...extraLayers.filter((l) => l[0] === 'blobs'),
    ...base,
    ...extraLayers.filter((l) => l[0] !== 'blobs'),
  ];

  return (
    <svg className={className} width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <radialGradient id={ids.crust} cx="50%" cy="45%" r="55%">
          <stop offset="78%" stopColor="#e9ad50" />
          <stop offset="100%" stopColor="#b8741f" />
        </radialGradient>
        <radialGradient id={ids.cheese} cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#fff1bd" />
          <stop offset="100%" stopColor="#f2bd52" />
        </radialGradient>
        <radialGradient id={ids.pep} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#e4513f" />
          <stop offset="100%" stopColor="#9d1f19" />
        </radialGradient>
      </defs>
      <circle cx={100} cy={103} r={96} fill="#000" opacity={0.12} />
      <circle cx={100} cy={100} r={96} fill={`url(#${ids.crust})`} />
      <circle cx={100} cy={100} r={86} fill="#efc06a" />
      <circle cx={100} cy={100} r={80} fill="#d33a2c" />
      <circle cx={100} cy={100} r={77} fill={`url(#${ids.cheese})`} />
      {layers.map(([layer, n], i) => (
        <g key={`${layer}${i}`}>{renderLayer(layer, n, `${art}${i}`, taken, ids)}</g>
      ))}
    </svg>
  );
}

function Bottle({ body, label, cap, liquid }: { body: string; label: string; cap: string; liquid?: string }) {
  return (
    <g>
      <ellipse cx={100} cy={178} rx={38} ry={6} fill="#000" opacity={0.1} />
      <rect x={88} y={14} width={24} height={14} rx={3} fill={cap} />
      <path d="M90 28h20v16c0 8 22 16 22 34v88a10 10 0 0 1-10 10H78a10 10 0 0 1-10-10V78c0-18 22-26 22-34z" fill={liquid ?? body} stroke="#00000022" strokeWidth={2} />
      <rect x={68} y={92} width={64} height={40} fill={label} />
      <rect x={76} y={108} width={48} height={8} rx={4} fill="#ffffffcc" />
      <path d="M76 60c4-6 10-10 12-14" stroke="#ffffff66" strokeWidth={4} strokeLinecap="round" fill="none" />
    </g>
  );
}

export function ItemArt({ art, size = 140, extras, className }: { art: ArtKey; size?: number; extras?: readonly Topping[]; className?: string }) {
  if (isPizzaArt(art)) return <PizzaArt art={art} size={size} extras={extras} className={className} />;
  let content: ReactNode;
  switch (art) {
    case 'cola':
      content = <Bottle body="#3b1a0f" liquid="#3b1a0f" label="#d7261e" cap="#d7261e" />;
      break;
    case 'dietCola':
      content = <Bottle body="#3b1a0f" liquid="#3b1a0f" label="#c9ccd1" cap="#c9ccd1" />;
      break;
    case 'sprite':
      content = <Bottle body="#bfe5c7" liquid="#cdeed4" label="#1f8a3b" cap="#1f8a3b" />;
      break;
    case 'water':
      content = <Bottle body="#dbeefd" liquid="#e6f4ff" label="#2f7fd0" cap="#2f7fd0" />;
      break;
    case 'knots':
    case 'cinnamon':
    case 'breadsticks': {
      const knot = art === 'knots';
      content = (
        <g>
          <ellipse cx={100} cy={150} rx={78} ry={22} fill="#000" opacity={0.08} />
          {[0, 1, 2, 3, 4].map((i) =>
            knot ? (
              <g key={i} transform={`translate(${48 + (i % 3) * 52} ${i < 3 ? 108 : 70})`}>
                <circle r={22} fill="#e3a94f" stroke="#b97b2c" strokeWidth={3} />
                <path d="M-12 -4c6-12 22-6 14 6s-16 4-10-6" fill="none" stroke="#b97b2c" strokeWidth={3} strokeLinecap="round" />
                <circle cx={-6} cy={8} r={2} fill="#4c8a34" />
                <circle cx={8} cy={-8} r={2} fill="#4c8a34" />
              </g>
            ) : (
              <g key={i} transform={`rotate(-12 100 100) translate(${30 + i * 28} 52)`}>
                <rect width={22} height={100} rx={11} fill={art === 'cinnamon' ? '#d9984a' : '#e8b764'} stroke="#b97b2c" strokeWidth={3} />
                {art === 'cinnamon' && [18, 40, 62, 84].map((y) => <circle key={y} cx={11} cy={y} r={2.4} fill="#7a4a1f" />)}
              </g>
            ),
          )}
          {art === 'cinnamon' && (
            <g transform="translate(152 150)">
              <ellipse rx={20} ry={8} fill="#ddd" />
              <ellipse cy={-3} rx={17} ry={6} fill="#fff8ec" />
            </g>
          )}
        </g>
      );
      break;
    }
    case 'cheesyBread':
      content = (
        <g transform="rotate(-8 100 100)">
          <rect x={30} y={62} width={140} height={80} rx={14} fill="#d89a45" stroke="#b97b2c" strokeWidth={3} />
          <rect x={38} y={68} width={124} height={66} rx={10} fill="#f6c64e" />
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M${66 + i * 28} 64v80`} stroke="#b97b2c" strokeWidth={3} />
          ))}
          {[50, 80, 120, 150].map((x) => (
            <circle key={x} cx={x} cy={96} r={5} fill="#fff1bd" />
          ))}
        </g>
      );
      break;
    case 'wings':
      content = (
        <g>
          <ellipse cx={100} cy={150} rx={80} ry={22} fill="#000" opacity={0.08} />
          {[[60, 110, -30], [110, 96, 20], [146, 124, -10], [86, 140, 40]].map(([x, y, r], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
              <ellipse rx={26} ry={17} fill="#d2571f" stroke="#9b3a12" strokeWidth={3} />
              <rect x={20} y={-5} width={20} height={10} rx={5} fill="#f2dcc0" />
              <circle cx={-8} cy={-5} r={3} fill="#f08a3e" />
            </g>
          ))}
          <g transform="translate(160 64)">
            <ellipse rx={20} ry={8} fill="#ddd" />
            <ellipse cy={-3} rx={17} ry={6} fill="#f6f6f0" />
          </g>
        </g>
      );
      break;
    case 'brownie':
      content = (
        <g>
          <ellipse cx={100} cy={160} rx={64} ry={14} fill="#000" opacity={0.08} />
          <rect x={44} y={92} width={112} height={60} rx={8} fill="#5a3320" />
          <rect x={52} y={60} width={96} height={44} rx={8} fill="#6d3f27" stroke="#4a2716" strokeWidth={3} />
          {[66, 92, 118, 136].map((x, i) => (
            <rect key={x} x={x} y={70 + (i % 2) * 14} width={8} height={6} rx={2} fill="#3a1f12" />
          ))}
        </g>
      );
      break;
    case 'cookie':
    default:
      content = (
        <g>
          <ellipse cx={100} cy={160} rx={60} ry={12} fill="#000" opacity={0.08} />
          <circle cx={100} cy={100} r={60} fill="#dda45a" stroke="#b97b2c" strokeWidth={3} />
          {[[78, 80], [118, 74], [96, 108], [132, 112], [72, 124], [110, 136]].map(([x, y]) => (
            <ellipse key={`${x}${y}`} cx={x} cy={y} rx={7} ry={5} fill="#4a2716" />
          ))}
        </g>
      );
  }
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
      {content}
    </svg>
  );
}

/** A real photo when the item has one; falls back to the drawing if missing or it fails to load. */
export function FoodPhoto({
  src,
  art,
  alt,
  size = 140,
  extras,
  className = '',
}: {
  src?: string;
  art: ArtKey;
  alt: string;
  size?: number;
  extras?: readonly Topping[];
  className?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || broken === src) return <ItemArt art={art} size={size} extras={extras} className={className} />;
  return <img src={src} alt={alt} className={`food-photo ${className}`} loading="lazy" decoding="async" onError={() => setBroken(src)} />;
}
