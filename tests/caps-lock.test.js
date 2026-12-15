import { expect, test } from 'bun:test';
import { Vector2 } from 'three';
import { blockCenter, CapsLock } from '../src/world/capsLock';
import { cardX, places } from '../src/world/places';

test('the giant key sits behind Blog, outside the route and the cards', () => {
  const caps = new CapsLock();
  expect(blockCenter.y).toBeLessThan(places.at(-1).z);
  for (const [i, place] of places.entries()) {
    for (const x of [0, cardX(i, 1.6), cardX(i, 390 / 844)]) {
      const position = new Vector2(x, place.z);
      expect(blockCenter.x).toBeGreaterThan(x);
      caps.press(position);
      caps.update(position, 1, true);
      expect(caps.near).toBe(false);
      expect(caps.amount).toBe(0);
    }
  }
});

test('walking up or pressing nearby grows Jo until leaving the area', () => {
  for (const tap of [false, true]) {
    const caps = new CapsLock();
    const pos = blockCenter.clone();
    pos.y += tap ? 14 : 7;
    if (tap) caps.press(pos);
    caps.update(pos, 0.275, true);
    expect(caps.amount).toBeCloseTo(0.5);
    caps.update(pos, 0.275, true);
    expect(caps.amount).toBe(1);
    pos.y = blockCenter.y + 18;
    caps.update(pos, 1, true);
    expect(caps.on).toBe(true);
    pos.y += 5;
    caps.update(pos, 1, true);
    expect(caps.amount).toBe(0);
    expect(caps.near).toBe(false);
  }
});

test('reduced motion switches sizes instantly and navigation resets the effect', () => {
  const caps = new CapsLock();
  caps.update(blockCenter, 0.01, false);
  expect(caps.amount).toBe(1);
  caps.reset();
  expect(caps.amount).toBe(0);
  expect(caps.on).toBe(false);
  expect(caps.near).toBe(false);
});
