import { expect, test } from 'bun:test';
import { Walker } from '../src/world/walker';
import { PadSwitch } from '../src/world/pads';
import { adjacentStop, places, spacing, projectZ, padOffset } from '../src/world/places';

function advance(walker, frames, yaw = 0) {
  for (let i = 0; i < frames; i++) walker.update(1 / 60, yaw);
}

test('walking straight through the world visits the four cards in either direction', () => {
  const walker = new Walker();
  function walk(key) {
    const stops = [];
    walker.key(key, true);
    for (let i = 0; i < 600; i++) {
      advance(walker, 1);
      const current = places[walker.section]?.id;
      if (current && current !== stops.at(-1)) stops.push(current);
    }
    walker.key(key, false);
    return stops;
  }
  expect(walker.section).toBe(-1);
  const route = ['about', 'projects', 'contact', 'blog'];
  expect(walk('w')).toEqual(route);
  expect(walker.position.y).toBeLessThan(places[3].z - 20);
  expect(walk('arrowdown')).toEqual(route.reverse());
  advance(walker, 60);
  expect(walker.position.y).toBeCloseTo(0);
});

test('scroll advances one stop, including from between cards, and respects both ends', () => {
  expect(adjacentStop(0, -1)).toBe(-1);
  expect(adjacentStop(0, 1)).toBe(0);
  for (const [i, place] of places.entries()) {
    expect(adjacentStop(place.z, 1)).toBe(Math.min(places.length - 1, i + 1));
    expect(adjacentStop(place.z, -1)).toBe(i - 1);
    const approach = place.z + spacing / 2;
    expect(adjacentStop(approach, 1)).toBe(i);
    expect(adjacentStop(approach, -1)).toBe(i - 1);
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

test('sideways movement changes which stop is active', () => {
  const walker = new Walker();
  walker.position.set(0, places[1].z);
  expect(walker.section).toBe(1);
  walker.stick.set(1, 0);
  advance(walker, 70);
  expect(walker.section).toBe(-1);
  walker.stick.set(-1, 0);
  advance(walker, 70);
  expect(walker.section).toBe(1);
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
