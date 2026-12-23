import { describe, expect, it } from 'vitest';
import { fakeBnd, fakeMsb, fakeNvm, slab, type FakeMesh } from '../fixtures/fake-disc.js';
import { aboveTheDrop, columns, cutFloors, MAX_FLOORS, partAt } from './floors.js';
import { readFloor } from './files.js';

const floorOf = (...meshes: FakeMesh[]) =>
    readFloor(fakeMsb(meshes.map((_, i) => ({ model: `n${i}` }))), fakeBnd(meshes.map((m, i) => [`n${i}.nvm`, fakeNvm(m)])));

describe('DES-19: a block cut into floors', () => {
    it('lists the ground in a column lowest first, a step on one floor once', () => {
        const cols = columns(floorOf(slab(0, 0, 2, 2, 10), slab(0, 0, 1, 2, 0), slab(0, 0, 1, 2, 1)));
        expect(cols.map(c => c.join()).sort()).toEqual(['0,10', '0,10', '10', '10']);
    });
    it('keeps level ground, and a hill with nothing over it, one floor', () => {
        expect(cutFloors(floorOf(slab(0, 0, 40, 10, 0)))).toEqual({ cuts: [], unparted: 0 });
        expect(cutFloors(floorOf(slab(0, 0, 40, 10, 0, 30)))).toEqual({ cuts: [], unparted: 0 });
    });
    it('cuts between a hall and a walk over it, away from both', () => {
        const { cuts, unparted } = cutFloors(floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 4, 12)));
        expect(cuts).toHaveLength(1);
        /* near the middle: a jump in the hall doesn't show the walk */
        expect(Math.abs((cuts[0] ?? 0) - 6)).toBeLessThanOrEqual(0.5);
        expect(unparted).toBe(0);
    });
    it('cuts away from ground at the middle height', () => {
        const { cuts } = cutFloors(floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 40, 12), slab(50, 0, 90, 40, 6)));
        expect(cuts).toHaveLength(1);
        expect(Math.abs((cuts[0] ?? 6) - 6)).toBeGreaterThanOrEqual(1);
    });
    it('takes ground a step up for one floor, and a low cellar for another', () => {
        expect(cutFloors(floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 40, 2))).cuts).toEqual([]);
        expect(cutFloors(floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 40, 3))).cuts).toHaveLength(1);
    });
    it('makes a floor of a small walk', () => expect(cutFloors(floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 8, 4, 12))).cuts).toHaveLength(1));
    it('makes no floor of a scrap', () => {
        const { cuts, unparted } = cutFloors(floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 4, 4, 12)));
        expect(cuts).toEqual([]);
        expect(unparted).toBeCloseTo(16 / 1600, 6);
    });
    it('still cuts where a scrap would be the cleanest cut', () => {
        const ramps = [slab(0, 0, 100, 20, 0, 10), slab(0, 0, 100, 20, 3, 13), slab(0, 30, 100, 70, 0, 13)];
        const plain = cutFloors(floorOf(...ramps));
        expect(plain.cuts.length).toBeGreaterThan(0);
        expect(cutFloors(floorOf(...ramps, slab(0, 60, 6, 65, 60))).cuts).toEqual(plain.cuts);
    });
    it('never cuts at a whole or half height, where level ground often is', () =>
        expect(cutFloors(floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 40, 3))).cuts.map(c => (c * 2) % 1)).toEqual([0.5]));
    it('stops at the most floors, and counts what is left over other ground', () => {
        const { cuts, unparted } = cutFloors(floorOf(...Array.from({ length: 9 }, (_, i) => slab(0, 0, 10, 10, i * 10))));
        expect(cuts).toHaveLength(MAX_FLOORS - 1);
        expect([...cuts]).toEqual([...cuts].sort((a, b) => a - b));
        expect(unparted).toBe(1);
    });
    it('refuses ground that is all upright', () =>
        expect(() => cutFloors(floorOf({ vertices: [[0, 0, 0], [1, 0, 0], [1, 9, 0]], triangles: [[0, 1, 2]] }))).toThrow(/no ground/));

    it('parts a ramp at the cut, its area kept', () => {
        const ramp = floorOf(slab(0, 0, 10, 10, 0, 10));
        const parted = partAt(ramp, 4);
        const area = (floor: typeof parted) =>
            floor.reduce((sum, { at: [a, b, c] }) => sum + Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2, 0);
        const low = parted.filter(t => t.at.every(p => p[1] <= 4));
        const high = parted.filter(t => t.at.every(p => p[1] >= 4));
        expect(low.length + high.length).toBe(parted.length);
        expect(area(low)).toBeCloseTo(40, 6);
        expect(area(high)).toBeCloseTo(60, 6);
    });
    it('parts a side two triangles share at one point, whichever way each runs along it', () => {
        for (let i = 1; i < 40; i++) {
            const [p, q] = [[i / 7, -i / 3, 0.1 * i] as const, [9.7 - i / 11, 5 + i / 13, 20.3] as const];
            const on = (a: typeof p, b: typeof p) =>
                partAt([{ at: [a, b, [-50, -50, 7]], piece: 0 }], 0.3).flatMap(t => t.at).filter(v => v[1] === 0.3 && v[0] > -5).map(v => v.join());
            expect(new Set([...on(p, q), ...on(q, p)]).size).toBe(new Set(on(p, q)).size);
        }
    });
    it('leaves a triangle that only touches the cut whole', () => {
        const level = floorOf(slab(0, 0, 10, 10, 4));
        expect(partAt(level, 4)).toEqual(level);
    });
    it('leaves out the longest drop and all under it', () => {
        const drop: FakeMesh = { vertices: [[0, -500, 0], [1, 98, 0], [1, -500, 1]], triangles: [[0, 1, 2]] };
        const floor = floorOf(slab(0, 0, 10, 10, -500), drop, slab(0, 0, 10, 10, 97), slab(0, 0, 10, 10, 120), slab(20, 0, 30, 10, 88));
        expect([...new Set(aboveTheDrop(floor).map(t => t.piece))]).toEqual([2, 3]);
    });
});
