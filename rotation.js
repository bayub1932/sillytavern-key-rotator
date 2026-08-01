export function parseKeys(value) {
  const seen = new Set();
  return String(value ?? '')
    .split(/\r?\n/)
    .map((key) => key.trim())
    .filter((key) => key && !key.startsWith('#'))
    .filter((key) => {
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}

export function normalizeIndex(index, keyCount) {
  if (!Number.isInteger(index) || index < 0 || keyCount <= 0) {
    return 0;
  }
  return index % keyCount;
}

export function selectKey(keys, index) {
  if (!Array.isArray(keys) || keys.length === 0) {
    return null;
  }
  const normalizedIndex = normalizeIndex(index, keys.length);
  return {
    index: normalizedIndex,
    key: keys[normalizedIndex],
    nextIndex: (normalizedIndex + 1) % keys.length,
  };
}

export function maskKey(key) {
  const value = String(key ?? '');
  if (value.length <= 8) {
    return '••••••••';
  }
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

