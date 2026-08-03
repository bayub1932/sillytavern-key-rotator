import assert from 'node:assert/strict';
import test from 'node:test';
import { maskKey, normalizeIndex, parseKeys, selectKey } from '../rotation.js';

test('parses one key per line and removes duplicates', () => {
  assert.deepEqual(parseKeys(' key-a\n\n# disabled\nkey-b\nkey-a '), ['key-a', 'key-b']);
});

test('selects keys in round-robin order', () => {
  const keys = ['a', 'b', 'c'];
  assert.deepEqual(selectKey(keys, 0), { index: 0, key: 'a', nextIndex: 1 });
  assert.deepEqual(selectKey(keys, 1), { index: 1, key: 'b', nextIndex: 2 });
  assert.deepEqual(selectKey(keys, 2), { index: 2, key: 'c', nextIndex: 0 });
  assert.deepEqual(selectKey(keys, 4), { index: 1, key: 'b', nextIndex: 2 });
});

test('normalizes invalid indexes and masks keys', () => {
  assert.equal(normalizeIndex(-1, 3), 0);
  assert.equal(maskKey('sk-1234567890'), 'sk-1••••7890');
  assert.equal(maskKey('short'), '••••••••');
});

test('keeps rotation positions independent between profiles', () => {
  const firstProfile = selectKey(['a1', 'a2'], 1);
  const secondProfile = selectKey(['b1', 'b2', 'b3'], 0);

  assert.equal(firstProfile.key, 'a2');
  assert.equal(firstProfile.nextIndex, 0);
  assert.equal(secondProfile.key, 'b1');
  assert.equal(secondProfile.nextIndex, 1);
});
