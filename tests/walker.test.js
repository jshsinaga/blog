import { expect, test } from 'bun:test';
import { Vector2 } from 'three';
import { Walker, sprintSpeed, walkSpeed, warpPath } from '../src/world/walker';
import { PadSwitch } from '../src/world/pads';
import {
  adjacentStop,
  arrivalRadius,
  cardX,
  places,
  spacing,
  projectZ,
  padOffset,
} from '../src/world/places';

function advance(walker, frames, yaw = 0) {
  for (let i = 0; i < frames; i++) walker.update(1 / 60, yaw);
}

test('warps follow the dashed branches and center line between every pair of stops', () => {
  for (const aspect of [1.6, 390 / 844]) {
    const stops = [new Vector2(), ...places.map((p, i) => new Vector2(cardX(i, aspect), p.z))];
    for (const from of stops) {
      for (const to of stops) {
        const path = warpPath(from, to, aspect);
        expect(path.getPoint(0).distanceTo(from)).toBeCloseTo(0);
        expect(path.getPoint(1).distanceTo(to)).toBeCloseTo(0);
        if (from === to) continue;
        const distance = Math.abs(from.x) + Math.abs(to.y - from.y) + Math.abs(to.x);
        expect(path.getLength()).toBeCloseTo(distance);
        const exit = path.getPoint(Math.abs(from.x) / distance);
        const entry = path.getPoint(1 - Math.abs(to.x) / distance);
        expect(exit.distanceTo(new Vector2(0, from.y))).toBeCloseTo(0);
        expect(entry.distanceTo(new Vector2(0, to.y))).toBeCloseTo(0);
        const middle = path.getPoint((Math.abs(from.x) + Math.abs(to.y - from.y) / 2) / distance);
        expect(middle.x).toBeCloseTo(0);
        expect(middle.y).toBeCloseTo((from.y + to.y) / 2);
      }
    }
  }
});

test('warps rejoin a nearby branch and travel directly between project pads', () => {
  const x = cardX(1, 1.6);
  const left = new Vector2(x - padOffset, projectZ);
  const right = new Vector2(x + padOffset, projectZ);
  const across = warpPath(left, right, 1.6);
  expect(across.getLength()).toBeCloseTo(2 * padOffset);
  expect(across.getPoint(0.5).x).toBeCloseTo(x);
  const offPath = new Vector2(left.x, projectZ + 2);
  const home = warpPath(offPath, new Vector2(), 1.6);
  expect(home.getPoint(2 / home.getLength()).distanceTo(left)).toBeCloseTo(0);
});

test('walking the center path in either direction never opens a card', () => {
  for (const aspect of [1.6, 390 / 844, 360 / 900]) {
    const walker = new Walker();
    walker.aspect = aspect;
    for (const key of ['w', 'arrowdown']) {
      walker.key(key, true);
      for (let i = 0; i < 600; i++) {
        advance(walker, 1);
        expect(walker.section).toBe(-1);
      }
      walker.key(key, false);
      if (key === 'w') expect(walker.position.y).toBeLessThan(places[3].z - 20);
    }
    advance(walker, 60);
    expect(walker.position.y).toBeCloseTo(0);
  }
});

test('scroll advances one stop, including from between cards, and respects both ends', () => {
  expect(adjacentStop(0, -1, -1)).toBe(-1);
  expect(adjacentStop(0, 1, -1)).toBe(0);
  for (const [i, place] of places.entries()) {
    expect(adjacentStop(place.z, 1, i)).toBe(Math.min(places.length - 1, i + 1));
    expect(adjacentStop(place.z, -1, i)).toBe(i - 1);
    expect(adjacentStop(place.z, 1, -1)).toBe(i);
    expect(adjacentStop(place.z, -1, -1)).toBe(i);
    const approach = place.z + spacing / 2;
    expect(adjacentStop(approach, 1, -1)).toBe(i);
    expect(adjacentStop(approach, -1, -1)).toBe(i - 1);
  }
});

test('joystick and diagonal movement share camera-relative controls and speed limits', () => {
  const walker = new Walker();
  walker.stick.set(0, -1);
  advance(walker, 60, Math.PI / 2);
  expect(walker.position.y).toBeCloseTo(0);
  expect(walker.position.x).toBeLessThan(-5);
  const speed = walker.velocity.length();
  walker.clear();
  expect(walker.stick.length()).toBe(0);
  walker.key('arrowleft', true);
  walker.key('w', true);
  advance(walker, 60);
  expect(walker.velocity.length()).toBeCloseTo(speed);
  expect(walker.section).toBe(-1);
});

test('reversing Key leaves forward movement relative to the same camera direction', () => {
  const walker = new Walker();
  walker.key('s', true);
  advance(walker, 4);
  expect(Math.abs(walker.facing)).toBeGreaterThan(0);
  expect(Math.abs(walker.facing)).toBeLessThan(Math.PI);
  advance(walker, 56);
  expect(Math.abs(walker.facing)).toBeCloseTo(Math.PI);
  walker.key('s', false);
  advance(walker, 60);
  expect(Math.abs(walker.facing)).toBeCloseTo(Math.PI);
  const z = walker.position.y;
  walker.key('w', true);
  advance(walker, 60);
  expect(walker.position.y).toBeLessThan(z);
  expect(walker.position.x).toBeCloseTo(0);
});

test('a sustained joystick turn settles at 90 degrees without circling', () => {
  const walker = new Walker();
  walker.stick.set(1, 0);
  advance(walker, 120);
  expect(walker.facing).toBeCloseTo(-Math.PI / 2);
  expect(walker.position.x).toBeGreaterThan(18);
  expect(walker.position.y).toBeCloseTo(0);
});

test('the trigger is a circle around the fixed sheet, independent of the path', () => {
  const walker = new Walker();
  for (const aspect of [1.6, 390 / 844, 360 / 900]) {
    walker.aspect = aspect;
    for (const [i, place] of places.entries()) {
      const x = cardX(i, aspect);
      walker.position.set(x * 0.1, place.z);
      expect(walker.section).toBe(-1);
      const radius = Math.min(5, Math.abs(x) * 0.86);
      for (let angle = 0; angle < 2 * Math.PI; angle += Math.PI / 4) {
        for (const r of [radius - 0.01, radius + 0.01]) {
          walker.position.set(x + Math.cos(angle) * r, place.cardZ + Math.sin(angle) * r);
          expect(walker.section).toBe(r < radius ? i : -1);
        }
      }
    }
  }
});

test('cards trigger close to each stop from either direction, including at sprint speed', () => {
  const walker = new Walker();
  walker.aspect = 1.6;
  for (const [i, place] of places.entries()) {
    for (const direction of [-1, 1]) {
      walker.position.set(cardX(i, walker.aspect), place.cardZ + direction * (arrivalRadius + 0.25));
      expect(walker.section).toBe(-1);
      walker.key(direction > 0 ? 'w' : 's', true);
      walker.key('shift', true);
      advance(walker, 5);
      expect(walker.section).toBe(i);
      advance(walker, 40);
      expect(walker.section).toBe(-1);
      walker.clear();
    }
  }
});

test('both project pads fit entirely inside the circle on desktop and mobile', () => {
  const walker = new Walker();
  const index = places.findIndex((place) => place.z === projectZ);
  for (const aspect of [1.6, 390 / 844, 360 / 900, 320 / 960]) {
    walker.aspect = aspect;
    for (const direction of [-1, 1]) {
      const x = cardX(index, aspect) + direction * (padOffset + 0.85);
      for (const z of [projectZ - 1.025, projectZ + 1.025]) {
        walker.position.set(x, z);
        expect(walker.section).toBe(index);
      }
    }
  }
});

test('sideways movement changes which stop is active', () => {
  const walker = new Walker();
  walker.position.set(cardX(1, walker.aspect), places[1].z);
  expect(walker.section).toBe(1);
  walker.stick.set(1, 0);
  advance(walker, 120);
  expect(walker.section).toBe(-1);
  walker.stick.set(-1, 0);
  advance(walker, 120);
  expect(walker.section).toBe(1);
});

test('Shift boosts movement without adding diagonal speed or interfering with jumps', () => {
  const walker = new Walker();
  walker.key('shift', true);
  advance(walker, 30);
  expect(walker.velocity.length()).toBe(0);
  walker.key('w', true);
  walker.key('arrowright', true);
  advance(walker, 60);
  expect(sprintSpeed).toBeGreaterThan(walkSpeed);
  expect(walker.velocity.length()).toBeCloseTo(sprintSpeed);
  walker.jump();
  advance(walker, 15);
  expect(walker.height).toBeGreaterThan(0);
  expect(walker.velocity.length()).toBeCloseTo(sprintSpeed);
  walker.key('shift', false);
  advance(walker, 60);
  expect(walker.velocity.length()).toBeCloseTo(walkSpeed);
  walker.key('shift', true);
  walker.clear();
  expect(walker.sprinting).toBe(false);
});

test('jump lands and repeated jumps in the air do not add lift', () => {
  const walker = new Walker();
  walker.jump();
  advance(walker, 20);
  expect(walker.height).toBeGreaterThan(0);
  walker.jump();
  advance(walker, 24);
  expect(walker.height).toBe(0);
  expect(walker.lift).toBe(0);
});

test('the jump reaches the same apex and lands in under half a second across frame rates', () => {
  for (const fps of [24, 60, 120]) {
    const walker = new Walker();
    walker.jump();
    let peak = 0;
    let frames = 0;
    while (walker.lift !== 0 || walker.height > 0) {
      walker.update(1 / fps, 0);
      peak = Math.max(peak, walker.height);
      expect(++frames).toBeLessThan(fps);
    }
    expect(peak).toBeCloseTo(0.93, 2);
    expect(frames / fps).toBeGreaterThan(0.43);
    expect(frames / fps).toBeLessThan(0.49);
  }
});

test('walking beyond the portfolio is unrestricted on both axes', () => {
  for (const [key, axis, sign] of [
    ['w', 'y', -1],
    ['s', 'y', 1],
    ['a', 'x', -1],
    ['d', 'x', 1],
  ]) {
    const walker = new Walker();
    walker.key(key, true);
    advance(walker, 1800);
    expect(walker.position[axis] * sign).toBeGreaterThan(290);
    expect(walker.section).toBe(-1);
  }
});

test('each arrow advances one project on landing and releases when leaving or jumping', () => {
  const pads = new PadSwitch();
  for (const direction of [-1, 1]) {
    const x = direction * padOffset;
    expect(pads.update(x, projectZ + 2, 0)).toBe(0);
    expect(pads.update(x, projectZ, 0.5)).toBe(0);
    expect(pads.update(x, projectZ, 0, false)).toBe(0);
    expect(pads.update(x, projectZ, 0)).toBe(direction);
    expect(pads.update(x, projectZ, 0)).toBe(0);
    expect(pads.held).toBe(direction);
    expect(pads.update(x, projectZ, 0.1)).toBe(0);
    expect(pads.held).toBe(0);
    expect(pads.update(x, projectZ, 0)).toBe(direction);
    expect(pads.update(0, projectZ, 0)).toBe(0);
    expect(pads.held).toBe(0);
  }
});
