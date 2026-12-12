import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseCategoryCountsResponse,
  parseGermanDate,
  parseMealsResponse,
} from '../src/import/source-shape.ts';
import { categoryCounts, mealWithoutCodes, recordedMeal } from './fixtures/source.ts';

test('SEC-20: a renamed price field fails the run and names the field', () => {
  const { student, ...withoutStudent } = recordedMeal;
  const renamed = { ...withoutStudent, preis_student: student };

  assert.throws(
    () => parseMealsResponse([renamed]),
    /meals\[0\]: field "student" is missing or not a number/,
  );
});

test('SEC-20: a price sent as a string fails the run', () => {
  assert.throws(
    () => parseMealsResponse([{ ...recordedMeal, student: '2.35' }]),
    /field "student" is missing or not a number/,
  );
});

test('SEC-20: a missing allergen field fails the run', () => {
  const { allergens, ...withoutAllergens } = recordedMeal;
  assert.ok(allergens);

  assert.throws(
    () => parseMealsResponse([withoutAllergens]),
    /field "allergens" is missing or not a string/,
  );
});

test('SEC-20: a response that is not an array fails the run', () => {
  assert.throws(() => parseMealsResponse({ meals: [] }), /not an array/);
  assert.throws(() => parseMealsResponse([null]), /meals\[0\] is not an object/);
});

test('extra fields the schema does not model are accepted', () => {
  const meals = parseMealsResponse([{ ...recordedMeal, brand_new_field: 'whatever' }]);

  assert.equal(meals.length, 1);
  assert.equal(meals[0]?.name, 'Sale: Mac and cheese');
});

test('an empty category returns no meals rather than failing', () => {
  assert.deepEqual(parseMealsResponse([]), []);
});

test('a missing English title becomes null', () => {
  const meals = parseMealsResponse([mealWithoutCodes]);

  assert.equal(meals[0]?.nameEn, null);
  assert.equal(meals[0]?.rawAllergenCodes, '');
});

test('converts the source date to ISO and rejects impossible days', () => {
  assert.equal(parseGermanDate('10.12.2026'), '2026-12-10');
  assert.equal(parseGermanDate('01.01.2027'), '2027-01-01');

  assert.throws(() => parseGermanDate('2026-12-10'), /not in DD\.MM\.YYYY form/);
  assert.throws(() => parseGermanDate('31.02.2026'), /not a real date/);
  assert.throws(() => parseGermanDate(''), /not in DD\.MM\.YYYY form/);
});

test('reads the dish count for each category', () => {
  const counts = parseCategoryCountsResponse(categoryCounts({ main: 5, vegan: 2, night: 0 }));

  assert.equal(counts.get('main'), 5);
  assert.equal(counts.get('night'), 0);
  assert.equal(counts.get('dessert'), undefined);
});

test('SEC-20: a malformed category entry fails the run', () => {
  assert.throws(
    () => parseCategoryCountsResponse([{ categories: 'main', meals_count: 1 }]),
    /field "categories" is missing or not a list of strings/,
  );
  assert.throws(
    () => parseCategoryCountsResponse([{ categories: ['main'] }]),
    /field "meals_count" is missing or not a number/,
  );
});
