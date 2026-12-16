import { expect, test } from 'bun:test';
import { Vector2 } from 'three';
import { FloorLoop, cellSize, floorSpacing, halfWidth, holePosition } from '../src/world/floorLoop';
import { Walker, gravity } from '../src/world/walker';
import { arrivalRadius, places, spacing } from '../src/world/places';

const hole = holePosition(16 / 9);

test('the opening stays on grid lines and moves farther right on wide screens', () => {
  const phone = holePosition(390 / 844);
  expect(hole.x).toBeGreaterThan(phone.x);
  for (const center of [phone, holePosition(4 / 3), hole]) {
    expect(center.x / cellSize).toBeCloseTo(Math.round(center.x / cellSize));
    expect(center.y / cellSize).toBeCloseTo(Math.round(center.y / cellSize));
    const fall = new FloorLoop(center);
    const walker = new Walker();
    walker.position.set(4 * cellSize, -6 * cellSize);
    fall.update(walker, 1 / 60, 0, true);
    expect(fall.active).toBe(false);
    walker.position.copy(center);
    fall.update(walker, 1 / 60, 0, true);
    expect(fall.active).toBe(true);
  }
});

test('the square leaves the path, small corner overlaps and jumps clear', () => {
  const walker = new Walker();
  const fall = new FloorLoop(hole);
  for (const offset of [new Vector2(-hole.x, 0), new Vector2(halfWidth, halfWidth), new Vector2(2.1, 2.1)]) {
    walker.position.copy(hole).add(offset);
    fall.update(walker, 1 / 60, 0, true);
    expect(fall.active).toBe(false);
  }
  walker.position.copy(hole);
  walker.jump();
  fall.update(walker, 1 / 60, 0, true);
  expect(fall.active).toBe(false);

  for (const x of [-2, 2]) {
    for (const z of [-2, 2]) {
      const key = new Walker();
      const corner = hole.clone().add(new Vector2(x, z));
      key.position.copy(corner);
      fall.update(key, 1 / 60, 0, true);
      expect(fall.active).toBe(true);
      expect(key.position.equals(corner)).toBe(true);
      expect(fall.axis.x).toBeCloseTo(-Math.sign(z) * Math.SQRT1_2);
      expect(fall.axis.z).toBeCloseTo(Math.sign(x) * Math.SQRT1_2);
      fall.reset(key);
    }
  }
});

test('half the base over any edge tips Jo inward, then he settles upright', () => {
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const walker = new Walker();
    const fall = new FloorLoop(hole);
    const outward = new Vector2(x, z);
    walker.position.copy(hole).addScaledVector(outward, halfWidth + 0.01);
    fall.update(walker, 1 / 60, 0, true);
    expect(fall.active).toBe(false);
    walker.position.copy(hole).addScaledVector(outward, halfWidth);
    fall.update(walker, 1 / 60, 0, true);
    expect(fall.active).toBe(true);
    expect(fall.axis.x).toBeCloseTo(-z);
    expect(fall.axis.z).toBeCloseTo(x);
    expect(fall.tilt).toBe(0);
    for (let i = 0; i < 12; i++) fall.update(walker, 1 / 60, 0, true);
    expect(fall.tilt).toBeGreaterThan(0.25);
    for (let i = 0; i < 30; i++) fall.update(walker, 1 / 60, 0, true);
    expect(fall.tilt).toBeLessThan(0.2);
    for (let i = 0; i < 5; i++) fall.update(walker, 1 / 60, 0, true);
    expect(fall.active).toBe(false);
    expect(fall.tilt).toBe(0);
  }
});

test('falling uses normal gravity and keeps movement and grid alignment through both levels', () => {
  for (const dt of [1 / 120, 1 / 30, 0.075]) {
    const walker = new Walker();
    const fall = new FloorLoop(hole);
    walker.key('w', true);
    walker.key('d', true);
    walker.key('shift', true);
    let entered = false;
    let elapsed = 0;
    let crossings = 0;
    let peakTilt = 0;
    for (let i = 0; i < 2 / dt; i++) {
      const previous = walker.position.clone();
      fall.update(walker, dt, 0, true);
      if (!fall.active) {
        if (entered) break;
        continue;
      }
      if (entered) elapsed += dt;
      entered = true;
      peakTilt = Math.max(peakTilt, fall.tilt);
      const offset = walker.position.clone().sub(previous).addScaledVector(walker.velocity, -dt);
      if (offset.length() > 0.001) {
        crossings++;
        offset.divideScalar(cellSize);
        expect(offset.x).toBeCloseTo(Math.round(offset.x));
        expect(offset.y).toBeCloseTo(Math.round(offset.y));
      }
      expect(walker.lift).toBeCloseTo(-gravity * elapsed);
      expect(walker.height).toBeCloseTo(crossings * floorSpacing - 0.5 * gravity * elapsed ** 2);
      expect(walker.velocity.length()).toBeGreaterThan(16);
    }
    expect(crossings).toBe(1);
    expect(peakTilt).toBeGreaterThan(0.4);
    expect(peakTilt).toBeLessThan(Math.PI / 2);
    expect(fall.tilt).toBe(0);
    expect(fall.active).toBe(false);
    expect(walker.position.distanceTo(hole)).toBeGreaterThan(halfWidth * 2);
    expect(walker.height).toBe(0);
    expect(walker.lift).toBe(0);
  }
});

test('reduced motion lands immediately in a different safe gap each time', () => {
  const walker = new Walker();
  const fall = new FloorLoop(hole);
  let lastGap = -1;
  for (let i = 0; i < 100; i++) {
    walker.position.copy(hole);
    fall.update(walker, 0.05, 0, false);
    expect(fall.active).toBe(false);
    expect(fall.tilt).toBe(0);
    expect(walker.height).toBe(0);
    for (const stop of places) expect(Math.abs(walker.position.y - stop.cardZ)).toBeGreaterThan(arrivalRadius);
    const gap = Math.floor(-walker.position.y / spacing);
    expect(gap).not.toBe(lastGap);
    lastGap = gap;
    fall.update(walker, 0.05, 0, true);
    expect(fall.active).toBe(false);
  }
});
