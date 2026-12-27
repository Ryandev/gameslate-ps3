import { describe, expect, it } from 'vitest';
import { fakeCollision, fakeMsb, inputFile, slab, upright, type FakeMesh } from '../fixtures/fake-disc.js';
import type { Triangle, Vec3 } from './files.js';
import { bounds } from './floors.js';
import { BESIDE_THE_WAY, groundUnder, spotsOff } from './spot-ground.js';

/* the floor enemies walk ends at x = 10; what is solid goes on */
const triangles = ({ vertices, triangles: of }: FakeMesh): Triangle[] =>
    of.map(([a, b, c]) => {
        const at = [a, b, c].map(i => vertices[i]);
        const [p, q, r] = at;
        if (!p || !q || !r) throw new Error('no corner');
        return { at: [p, q, r] as const, piece: 0 };
    });
const FLOOR = triangles(slab(0, 0, 10, 10, 0));
const groundFor = (spots: readonly Vec3[], solids: readonly (FakeMesh & { filter?: number })[], shut: readonly Vec3[] = []): Triangle[] => {
    const { parts, archive } = fakeCollision([...solids]);
    return groundUnder(FLOOR, spots, { msb: fakeMsb(parts), hkx: inputFile('x', archive) }, shut);
};
const across = (ground: readonly Triangle[], axis: 0 | 1 | 2) => bounds(ground.flatMap(t => t.at.map(p => p[axis])));
const has = (ground: readonly Triangle[], spot: Vec3): boolean => spotsOff(ground, [spot]).length === 0;
const LEDGE = slab(0, 0, 60, 10, 0);

describe('DES-61: ground is drawn under what is pinned past the walkable floor', () => {
    it('adds none where the floor is under a pin or just beside it', () => {
        expect(groundFor([[5, 0, 5], [10.5, 0, 5]], [LEDGE])).toEqual([]);
        expect(groundFor([[11, 0, 5]], [LEDGE])).not.toEqual([]);
    });
    it('draws the way back to the floor, a few metres wide, and nothing of what goes on past the pin', () => {
        const ground = groundFor([[25, 0, 5]], [LEDGE]);
        for (let x = 10.5; x <= 25; x += 0.5) expect(has(ground, [x, 0, 5]), `${x}`).toBe(true);
        expect(across(ground, 0)[1]).toBeCloseTo(25 + BESIDE_THE_WAY, 5);
        expect(across(ground, 2).map(z => Math.abs(z - 5) <= BESIDE_THE_WAY + 1e-6)).toEqual([true, true]);
    });
    it('goes round a wall, by the ground on this side of it', () => {
        const wall = upright(18, -1, 18, 8, 0, 3);
        const ground = groundFor([[22, 0, 1]], [LEDGE, wall]);
        expect(has(ground, [18, 0, 9])).toBe(true);
        expect(has(groundFor([[22, 0, 1]], [LEDGE]), [18, 0, 9])).toBe(false);
    });
    it('draws the ground at the pin alone where there is no way on foot', () => {
        const island = slab(20, 0, 40, 10, 4);
        const ground = groundFor([[30, 4, 5]], [LEDGE, island]);
        expect(across(ground, 0).map(x => Math.round(x * 10) / 10)).toEqual([30 - BESIDE_THE_WAY, 30 + BESIDE_THE_WAY]);
        expect(across(ground, 1)).toEqual([4, 4]);
    });
    it('makes nothing up where nothing solid is under a pin, or only what stops nobody', () => {
        expect(groundFor([[30, 9, 5]], [LEDGE])).toEqual([]);
        expect(groundFor([[30, 0, 5]], [{ ...LEDGE, filter: 9 }])).toEqual([]);
    });
    it('never leads through a wall that isn’t there (DES-37)', () => {
        const lane = [slab(0, 0, 40, 2, 0), upright(10, -0.1, 40, -0.1, 0, 3), upright(10, 2.1, 40, 2.1, 0, 3)];
        const spot: Vec3 = [25, 0, 1];
        expect(has(groundFor([spot], lane), [16, 0, 1])).toBe(true);
        const shut = groundFor([spot], lane, [[16, 0, 1]]);
        expect(has(shut, [16, 0, 1])).toBe(false);
        expect(has(shut, spot)).toBe(true);
    });
    it('numbers its pieces apart from the disc’s, which alone say where a part’s levels are cut', () =>
        expect(groundFor([[25, 0, 5]], [LEDGE]).every(t => t.piece < 0)).toBe(true));
});
