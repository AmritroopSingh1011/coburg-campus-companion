import assert from 'node:assert/strict';
import { test } from 'node:test';
import de from '../src/i18n/de.json' with { type: 'json' };
import en from '../src/i18n/en.json' with { type: 'json' };
import { allergenLabel, categoryLabel, translate } from '../src/i18n/messages.ts';

const SOURCE_CATEGORIES = [
  'main',
  'vegan',
  'night',
  'side',
  'dessert',
  'salad',
  'pasta_counter',
  'food_truck',
];

const ALLERGEN_CODES = [
  'a',
  'b',
  'c',
  'd',
  'e',
  'f',
  'g',
  'h',
  'i',
  'j',
  'k',
  'l',
  'm',
  'n',
  'a1',
  'a2',
  'a3',
  'a4',
  'a5',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'h7',
  'h8',
];

const german: Record<string, string> = de;
const english: Record<string, string> = en;

function placeholdersOf(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort();
}

test('de.json and en.json have exactly the same keys', () => {
  const germanKeys = Object.keys(german).sort();
  const englishKeys = Object.keys(english).sort();

  // deepEqual rather than a count: it names the key that is missing.
  assert.deepEqual(englishKeys, germanKeys);
});

test('every placeholder in a German string appears in its English twin', () => {
  for (const [key, text] of Object.entries(german)) {
    assert.deepEqual(
      placeholdersOf(english[key] ?? ''),
      placeholdersOf(text),
      `placeholders differ for "${key}"`,
    );
  }
});

test('no message is left empty in either language', () => {
  for (const key of Object.keys(german)) {
    assert.ok(german[key]?.trim(), `de.json has no text for "${key}"`);
    assert.ok(english[key]?.trim(), `en.json has no text for "${key}"`);
  }
});

test('every source category and allergen code has a short label', () => {
  // A new category or allergen code reaching the UI without a label would show
  // the raw key to a student, so the lists are checked here, not at runtime.
  for (const category of SOURCE_CATEGORIES) {
    assert.ok(german[`category.${category}`], `de.json has no label for category ${category}`);
  }
  for (const code of ALLERGEN_CODES) {
    assert.ok(german[`allergen.${code}`], `de.json has no label for allergen ${code}`);
  }
});

test('translate fills placeholders and falls back to the key', () => {
  assert.equal(translate('de', 'showDishes', { count: 6 }), '6 Gerichte anzeigen');
  assert.equal(translate('en', 'showDishes', { count: 6 }), 'Show 6 dishes');
  assert.equal(translate('de', 'updatedToday', { time: '04:30' }), 'Stand heute, 04:30');

  // A placeholder with no value is left visible rather than blanked out.
  assert.equal(translate('de', 'showNextDay'), '{day} ansehen');
});

test('an unseeded allergen code falls back to the name the API sent', () => {
  assert.equal(allergenLabel('de', 'a1', 'Weizengluten'), 'Weizen');
  assert.equal(allergenLabel('en', 'h4', 'Cashews'), 'Cashews');
  // FR-33: a code the seed does not know still has to render.
  assert.equal(allergenLabel('de', 'zz', 'zz'), 'zz');
});

test('a category key with no label renders as itself, not as blank', () => {
  assert.equal(categoryLabel('de', 'main'), 'Hauptgerichte');
  assert.equal(categoryLabel('en', 'salad'), 'Snacks & salads');
  assert.equal(categoryLabel('de', 'brand_new'), 'brand_new');
});
