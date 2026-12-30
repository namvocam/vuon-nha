import { expect, test } from 'vitest';
import { mulberry32 } from '../../src/rules/rng';

const take = (seed: number, n: number) => {
  const r = mulberry32(seed);
  return Array.from({ length: n }, () => r());
};

test('cùng seed cho cùng dãy', () => {
  expect(take(42, 5)).toEqual(take(42, 5));
});

test('seed khác cho dãy khác', () => {
  expect(take(1, 5)).not.toEqual(take(2, 5));
});

test('mọi số nằm trong [0,1)', () => {
  for (const seed of [0, 1, 4294967295]) {
    for (const v of take(seed, 200)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  }
});
