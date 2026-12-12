import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifySourceCodes,
  hasAllergenData,
  parseDietaryIcons,
  type KnownCodes,
} from '../src/import/source-codes.ts';

// The seeded vocabularies: 27 allergen codes, 18 additive codes.
const known: KnownCodes = {
  allergens: new Set([
    ...'abcdefghijklmn'.split(''),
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
  ]),
  additives: new Set(Array.from({ length: 18 }, (_, index) => String(index + 1))),
};

test('splits a mixed code string into separate additive and allergen lists', () => {
  const classified = classifySourceCodes('1, 14, 16, i, a1', known);

  assert.deepEqual(classified.additiveCodes, ['1', '14', '16']);
  assert.deepEqual(classified.allergenCodes, ['i', 'a1']);
  assert.deepEqual(classified.unknownCodes, []);
});

test('handles the recorded response string, which has no spaces', () => {
  const classified = classifySourceCodes('1,2,3,14,16,c,f,g,i,j,a1,a3', known);

  assert.deepEqual(classified.additiveCodes, ['1', '2', '3', '14', '16']);
  assert.deepEqual(classified.allergenCodes, ['c', 'f', 'g', 'i', 'j', 'a1', 'a3']);
  assert.deepEqual(classified.unknownCodes, []);
});

test('THR-1: a code absent from the seed is kept, not dropped', () => {
  const classified = classifySourceCodes('a1,zz,99', known);

  assert.deepEqual(classified.allergenCodes, ['a1']);
  assert.deepEqual(classified.unknownCodes, ['zz', '99']);
});

test('THR-1: codes are case-sensitive, so A1 is unknown rather than a1', () => {
  const classified = classifySourceCodes('A1', known);

  assert.deepEqual(classified.allergenCodes, []);
  assert.deepEqual(classified.unknownCodes, ['A1']);
});

test('ignores empty entries and repeats', () => {
  const classified = classifySourceCodes('a1,,a1, ,i', known);

  assert.deepEqual(classified.allergenCodes, ['a1', 'i']);
  assert.deepEqual(classified.additiveCodes, []);
  assert.deepEqual(classified.unknownCodes, []);
});

test('a dish with no codes at all has no allergen data', () => {
  assert.equal(hasAllergenData(classifySourceCodes('', known)), false);
});

test('a dish carrying only additives has no allergen data', () => {
  const classified = classifySourceCodes('1,12', known);

  assert.deepEqual(classified.additiveCodes, ['1', '12']);
  assert.equal(hasAllergenData(classified), false);
});

test('a dish carrying only an unrecognised code has no allergen data', () => {
  const classified = classifySourceCodes('zz', known);

  assert.deepEqual(classified.unknownCodes, ['zz']);
  assert.equal(hasAllergenData(classified), false);
});

test('a recognised allergen code counts as allergen data', () => {
  assert.equal(hasAllergenData(classifySourceCodes('a1', known)), true);
});

test('maps the two dietary icons v1 uses and reports the rest', () => {
  assert.deepEqual(parseDietaryIcons('54'), { tagCodes: ['vegan'], ignoredIconIds: [] });
  assert.deepEqual(parseDietaryIcons('53,57'), {
    tagCodes: ['vegetarian'],
    ignoredIconIds: ['57'],
  });
  assert.deepEqual(parseDietaryIcons('65'), { tagCodes: [], ignoredIconIds: ['65'] });
  assert.deepEqual(parseDietaryIcons(''), { tagCodes: [], ignoredIconIds: [] });
});
