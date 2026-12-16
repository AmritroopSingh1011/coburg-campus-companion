import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acceptFilters,
  applyFilters,
  carriesExcludedAllergen,
  isFiltering,
  matchesDiet,
  NO_FILTERS,
} from '../src/lib/filters.ts';
import type { Allergen, Coded, MenuItem } from '../src/types/menu.ts';

function allergen(code: string, parentCode: string | null): Allergen {
  return { code, parentCode, nameDe: code, nameEn: null };
}

function tag(code: string): Coded {
  return { code, nameDe: code, nameEn: null };
}

function dish(name: string, overrides: Partial<MenuItem> = {}): MenuItem {
  return {
    id: name.length,
    name,
    nameEn: null,
    category: 'main',
    position: 1,
    priceUnit: 'portion',
    allergenInfo: 'complete',
    allergens: [],
    additives: [],
    unknownCodes: [],
    dietaryTags: [],
    prices: [{ tier: 'student', amountCents: 260 }],
    ...overrides,
  };
}

// The real fixture from SRS US-2: tagged i and a1, with no bare a.
const roteLinsenbolognese = dish('Rote Linsenbolognese mit Pasta', {
  allergens: [allergen('i', null), allergen('a1', 'a')],
  additives: [tag('1'), tag('14'), tag('16')],
});

const chiliConCarne = dish('Chili con Carne mit Kräuterreis', {
  allergenInfo: 'missing',
  additives: [tag('1'), tag('2'), tag('14')],
});

const unknownCodeDish = dish('Gericht mit unbekanntem Code', {
  allergenInfo: 'incomplete',
  allergens: [allergen('a1', 'a')],
  unknownCodes: ['zz'],
});

const haselnussDish = dish('Haselnusskuchen', { allergens: [allergen('h2', 'h')] });
const roggenDish = dish('Roggenbrot', { allergens: [allergen('a2', 'a')] });
const veganSalad = dish('Couscous-Curry-Salat', {
  priceUnit: 'per_100g',
  allergens: [allergen('f', null)],
  dietaryTags: [tag('vegan')],
});
const vegetarianRosti = dish('Röstis mit Pilzrahmsoße', {
  allergens: [allergen('c', null), allergen('g', null)],
  dietaryTags: [tag('vegetarian')],
});

test('FR-32: Rote Linsenbolognese is hidden when a is excluded', () => {
  // The dish carries a1 and no bare a. Exact-code matching would list it as
  // gluten-free, which is the failure FR-15 and FR-32 exist to prevent.
  const visible = applyFilters([roteLinsenbolognese], { diet: 'all', excluded: ['a'] });

  assert.deepEqual(visible, []);
  assert.equal(carriesExcludedAllergen(roteLinsenbolognese, new Set(['a'])), true);

  // And it is listed when gluten is not excluded, so the test cannot pass by
  // hiding everything.
  assert.deepEqual(applyFilters([roteLinsenbolognese], NO_FILTERS), [roteLinsenbolognese]);
});

test('FR-32: excluding h hides a dish tagged only h2', () => {
  assert.deepEqual(applyFilters([haselnussDish], { diet: 'all', excluded: ['h'] }), []);
  assert.deepEqual(applyFilters([haselnussDish], { diet: 'all', excluded: ['h2'] }), []);
});

test('FR-32: excluding a1 does not hide a dish tagged only a2', () => {
  // Exclusion runs parent to child, never sideways between siblings.
  assert.deepEqual(applyFilters([roggenDish], { diet: 'all', excluded: ['a1'] }), [roggenDish]);
  assert.deepEqual(applyFilters([roteLinsenbolognese], { diet: 'all', excluded: ['a2'] }), [
    roteLinsenbolognese,
  ]);

  // The parent still catches both children.
  assert.deepEqual(applyFilters([roggenDish], { diet: 'all', excluded: ['a'] }), []);
});

test('FR-15: a dish with missing allergen data is hidden as soon as anything is excluded', () => {
  // Excluding celery, which this dish is not known to contain. It is hidden
  // anyway: absent data never means safe.
  assert.deepEqual(applyFilters([chiliConCarne], { diet: 'all', excluded: ['i'] }), []);
});

test('FR-33: a dish with an unrecognised code is hidden as soon as anything is excluded', () => {
  assert.deepEqual(applyFilters([unknownCodeDish], { diet: 'all', excluded: ['n'] }), []);
});

test('FR-15: with nothing excluded, an unknown dish is still listed', () => {
  // It carries its warning instead of disappearing: hiding it would be a
  // different lie, and UI_DESIGN forbids an empty screen.
  const visible = applyFilters([chiliConCarne, unknownCodeDish], NO_FILTERS);
  assert.deepEqual(visible, [chiliConCarne, unknownCodeDish]);
});

test('FR-10: the vegan filter hides a merely vegetarian dish', () => {
  assert.equal(matchesDiet(vegetarianRosti, 'vegan'), false);
  assert.deepEqual(applyFilters([veganSalad, vegetarianRosti], { diet: 'vegan', excluded: [] }), [
    veganSalad,
  ]);
});

test('FR-10: the vegetarian filter keeps vegan dishes', () => {
  // Vegan is a stricter vegetarian; excluding it would surprise the user.
  const visible = applyFilters([veganSalad, vegetarianRosti, roteLinsenbolognese], {
    diet: 'vegetarian',
    excluded: [],
  });
  assert.deepEqual(visible, [veganSalad, vegetarianRosti]);
});

test('FR-14: filters can hide every dish, and that state is detectable', () => {
  const menu = [roteLinsenbolognese, chiliConCarne, veganSalad];
  const filters = { diet: 'vegan' as const, excluded: ['f'] };

  assert.deepEqual(applyFilters(menu, filters), []);
  assert.equal(isFiltering(filters), true);
  assert.equal(isFiltering(NO_FILTERS), false);
});

test('FR-34: an additive code excludes nothing, even if one reaches the filter', () => {
  // Additives are never offered as options. Should a numeric code arrive from
  // storage anyway, it must not act as an allergen: "1" is "with colouring".
  const menu = [roteLinsenbolognese, veganSalad];
  const visible = applyFilters(menu, { diet: 'all', excluded: ['1', '14', '16'] });

  // Only the unknown-data rule applies, and both dishes have complete data.
  assert.deepEqual(visible, menu);
});

test('a dish carrying several allergens is hidden if any one is excluded', () => {
  assert.deepEqual(applyFilters([vegetarianRosti], { diet: 'all', excluded: ['g'] }), []);
  assert.deepEqual(applyFilters([vegetarianRosti], { diet: 'all', excluded: ['c'] }), []);
});

test('FR-13: stored filters are validated before they are applied', () => {
  assert.deepEqual(acceptFilters({ diet: 'vegan', excluded: ['a', 'h'] }), {
    diet: 'vegan',
    excluded: ['a', 'h'],
  });

  // Anything a hand-edited value could hold is rejected, so a broken store
  // falls back to showing everything rather than to filtering unpredictably.
  for (const broken of [
    null,
    'vegan',
    { diet: 'carnivore', excluded: [] },
    { diet: 'vegan' },
    { diet: 'vegan', excluded: 'a' },
    { diet: 'vegan', excluded: [1, 2] },
  ]) {
    assert.equal(acceptFilters(broken), null, `${JSON.stringify(broken)} should be rejected`);
  }
});
