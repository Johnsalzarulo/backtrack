import { expect, test } from 'vitest';
import { fitTv } from '../src/tvWindow.ts';

test('a flat screen gets the whole window, unstretched', () => {
  expect(fitTv(1920, 1080, { screen: 'flat', edges: 0 })).toEqual({ width: 1920, height: 1080, stretch: 1 });
});

test('an old TV gets a 4:3 picture stretched to fill a wide window', () => {
  const { width, height, stretch } = fitTv(1920, 1080, { screen: 'crt', edges: 0 });
  expect([width, height]).toEqual([1440, 1080]);
  // The converter squeezes 1920 by 1080 into 4:3, which has to undo the stretch.
  expect(stretch * ((4 / 3) / (1920 / 1080))).toBeCloseTo(1);
});

test('edges take the same share from every side', () => {
  const { width, height, stretch } = fitTv(1920, 1080, { screen: 'crt', edges: 5 });
  expect(height).toBeCloseTo(1080 * 0.9);
  expect(width * stretch).toBeCloseTo(1920 * 0.9);
  expect(width / height).toBeCloseTo(4 / 3);
});
