import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLanguage } from '../src/i18n/messages.ts';
import { readStored, writeStored, type DeviceStorage } from '../src/lib/storage.ts';

function fakeStorage(initial: Record<string, string> = {}): DeviceStorage & {
  contents: Map<string, string>;
} {
  const contents = new Map(Object.entries(initial));
  return {
    contents,
    getItem: (key) => contents.get(key) ?? null,
    setItem: (key, value) => {
      contents.set(key, value);
    },
  };
}

function failingStorage(): DeviceStorage {
  return {
    getItem: () => {
      throw new Error('access denied');
    },
    setItem: () => {
      throw new Error('quota exceeded');
    },
  };
}

const acceptLanguage = (value: unknown) => (isLanguage(value) ? value : null);
const acceptCodes = (value: unknown) =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string') ? value : null;

test('FR-13: a stored choice survives a reload', () => {
  const storage = fakeStorage();

  writeStored(storage, 'ccc.language', 'en');
  writeStored(storage, 'ccc.excludedAllergens', ['a', 'h']);

  // A reload is a fresh read from the same device storage.
  assert.equal(readStored(storage, 'ccc.language', acceptLanguage, 'de'), 'en');
  assert.deepEqual(readStored(storage, 'ccc.excludedAllergens', acceptCodes, []), ['a', 'h']);
});

test('a hand-edited stored value falls back to the default instead of throwing', () => {
  // Local storage is writable by anyone with developer tools open, so every
  // read is treated as untrusted input.
  const cases = ['"fr"', 'null', '42', '{"language":"en"}', 'not json at all', '[1, 2]'];

  for (const raw of cases) {
    const storage = fakeStorage({ 'ccc.language': raw });
    assert.equal(
      readStored(storage, 'ccc.language', acceptLanguage, 'de'),
      'de',
      `${raw} should not be accepted as a language`,
    );
  }

  const mixed = fakeStorage({ 'ccc.excludedAllergens': '["a", 7]' });
  assert.deepEqual(readStored(mixed, 'ccc.excludedAllergens', acceptCodes, []), []);
});

test('an unreadable store falls back rather than breaking the page', () => {
  assert.equal(readStored(failingStorage(), 'ccc.language', acceptLanguage, 'de'), 'de');
  assert.equal(readStored(null, 'ccc.language', acceptLanguage, 'de'), 'de');

  // Writing must stay silent too: a full store is not a reason to crash.
  assert.doesNotThrow(() => {
    writeStored(failingStorage(), 'ccc.language', 'en');
  });
  assert.doesNotThrow(() => {
    writeStored(null, 'ccc.language', 'en');
  });
});

test('a key that was never written returns the default', () => {
  assert.equal(readStored(fakeStorage(), 'ccc.language', acceptLanguage, 'de'), 'de');
});
