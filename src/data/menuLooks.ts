import type { ArtKey, Category } from '../types';

/** Bundled menu photos live in public/menu (see public/menu/CREDITS.md). */
export const photo = (name: string) => `${import.meta.env.BASE_URL}menu/${name}.webp`;

interface Look {
  art: ArtKey;
  photo?: string;
  short?: string;
}

/**
 * The backend menu has only id, name, category and price. Photos and drawings are matched
 * to items by name here; the first pattern that matches wins.
 */
const LOOKS: [RegExp, Look][] = [
  [/diet/i, { art: 'dietCola', photo: 'dr-diet' }],
  [/coke|coca/i, { art: 'cola', photo: 'dr-coke', short: 'Coke 2L' }],
  [/cola|soda|pepsi/i, { art: 'cola', photo: 'dr-coke' }],
  [/sprite|lemon.?lime/i, { art: 'sprite', photo: 'dr-sprite' }],
  [/water/i, { art: 'water', photo: 'dr-water', short: 'Water' }],
  [/pepperoni/i, { art: 'pepperoni', photo: 'pz-pepperoni' }],
  [/meat/i, { art: 'meatLovers', photo: 'pz-meat' }],
  [/veg/i, { art: 'veggie', photo: 'pz-veggie' }],
  [/margherita/i, { art: 'margherita', photo: 'pz-margherita' }],
  [/hawaiian|pineapple/i, { art: 'hawaiian', photo: 'pz-hawaiian' }],
  [/knot/i, { art: 'knots', photo: 'sd-knots' }],
  [/wing/i, { art: 'wings', photo: 'sd-wings', short: 'Wings' }],
  [/breadstick/i, { art: 'breadsticks', photo: 'sd-breadsticks' }],
  [/cheesy bread|cheese bread/i, { art: 'cheesyBread', photo: 'sd-cheesybread' }],
  [/cinnamon/i, { art: 'cinnamon', photo: 'ds-cinnamon' }],
  [/brownie/i, { art: 'brownie', photo: 'ds-brownie' }],
  [/cookie/i, { art: 'cookie', photo: 'ds-cookie', short: 'Cookie' }],
  [/cheese/i, { art: 'cheese', photo: 'pz-cheese' }],
];

const PIZZA_ART = new Set<ArtKey>(['cheese', 'pepperoni', 'meatLovers', 'veggie', 'margherita', 'hawaiian']);

const DEFAULT_ART: Record<Category, ArtKey> = { Pizzas: 'cheese', Sides: 'breadsticks', Drinks: 'cola', Desserts: 'cookie' };

/** Drawing, bundled photo and receipt short name for a menu item. Unknown items get a drawing for their category. */
export function lookFor(name: string, category: Category): { art: ArtKey; image?: string; short?: string } {
  // A "Cheesy Bread" side must not get the cheese pizza photo, so prefer a look from the same category.
  const sameKind = ([re, look]: [RegExp, Look]) => re.test(name) && PIZZA_ART.has(look.art) === (category === 'Pizzas');
  const look = (LOOKS.find(sameKind) ?? LOOKS.find(([re]) => re.test(name)))?.[1];
  if (!look) return { art: DEFAULT_ART[category] };
  return { art: look.art, image: look.photo ? photo(look.photo) : undefined, short: look.short };
}

export { DEFAULT_ART };
