import test from 'node:test'; import assert from 'node:assert/strict'; import { Pacer } from '../src/pace.ts';
/** Frames drawn in a second on a display that refreshes `hz` times, with uneven timestamps as on a real phone. */
const drawn = (p: Pacer, hz: number, limit: number) => { let now = 1000, n = 0; for (let i = 0; i < hz * 3; i++) { now = 1000 + (i * 1000) / hz + Math.sin(i * 7.3) * 0.8; if (p.due(now, limit) && i >= hz * 2) n++; } return n; };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= 1, `${a} is not ${b}`);
test('fast phone screens are drawn at an even 45 to 72 frames a second', () => { for (const [hz, want] of [[60, 60], [90, 45], [120, 60], [144, 72]]) near(drawn(new Pacer(), hz, 60), want); });
test('menus run at 30, and a desktop is never held back', () => { for (const hz of [60, 90, 120]) near(drawn(new Pacer(), hz, 30), 30); near(drawn(new Pacer(), 120, Infinity), 120); });
test('a phone that cannot keep up draws all it can, and still knows it is behind', () => { const p = new Pacer(); drawn(p, 60, 60); near(drawn(p, 33, 60), 33); assert.ok(p.goal(60) > 55); });
test('a held-back rate does not look like a slow phone', () => { const p = new Pacer(); drawn(p, 90, 60); assert.ok(Math.abs(p.goal(60) - 45) < 2); });
