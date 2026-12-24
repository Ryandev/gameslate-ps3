import { describe, expect, it } from 'vitest';
import { fakeBnd, fakeCollision, fakeHavok, fakeMsb, inputFile, slab, upright, type FakeMesh } from '../fixtures/fake-disc.js';
import { FALL, isCollision, readCollision, type Side } from './collision.js';
import type { Vec3 } from './files.js';

/* a walk ten long, its open side at x = 0 with the way off it to higher x; the ground under it is in the collision too */
const EDGE: Side = [[0, 0, 0], [0, 0, 10], [1, 0]];
const UNDER = slab(-4, -2, 0.1, 12, 0);
const far = (x0: number, y: number, y1 = y): FakeMesh => slab(x0, -2, 20, 12, y, y1);
const wall = (x: number, y0 = 0, y1 = 3): FakeMesh => upright(x, -2, x, 12, y0, y1);

const sorted = (...solids: Array<FakeMesh & { filter?: number }>) => {
    const { parts, archive } = fakeCollision(solids);
    return readCollision(fakeMsb(parts), archive, [EDGE]).sorted([EDGE]);
};
const kinds = (...solids: Array<FakeMesh & { filter?: number }>) => sorted(...solids).map(e => e.kind);

describe('DES-36: what the walkable floor ends at', () => {
    it.each<[string, Array<FakeMesh & { filter?: number }>, string]>([
        ['a wall half a metre on', [UNDER, far(0, 0), wall(0.5)], 'wall'],
        ['a wall where level ground ends', [UNDER, far(0, 0), wall(2.4)], 'wall'],
        ['a wall with a drop behind it', [UNDER, wall(0.5), far(0.5, -20)], 'wall'],
        ['ground far below', [UNDER, far(-4, -20)], 'drop'],
        ['ground far below, past a step out', [UNDER, slab(0, -2, 1.2, 12, 0), far(-4, -20)], 'drop'],
        ['a fall that kills', [UNDER, { ...far(-4, -20), filter: 14 }], 'drop'],
        ['a ledge a fall short of a drop', [UNDER, far(-4, -(FALL - 0.5))], 'unknown'],
        ['a crack with ground past it', [UNDER, far(-4, -20), far(0.7, 0)], 'unknown'],
        ['a drop with a low rail before it', [UNDER, far(-4, -20), wall(0.3, 0, 0.4)], 'unknown'],
        ['a drop from ground the collision lacks: a bridge that is an object', [far(-4, -20)], 'unknown'],
        ['nothing at all below: the next part’s ground, maybe', [UNDER], 'unknown'],
        ['level ground going on', [UNDER, far(0, 0)], 'unknown'],
        ['a slope the player walks', [UNDER, far(0, 0, 16)], 'unknown'],
        ['a wall that only enemies meet', [UNDER, far(0, 0), { ...wall(0.5), filter: 11 }], 'unknown'],
        ['water far below', [UNDER, { ...far(-4, -20), filter: 9 }], 'unknown'],
        ['a wall over head height', [UNDER, far(0, 0), wall(0.5, 2, 6)], 'unknown'],
        ['a low rail, then a step of level ground, then a drop', [UNDER, slab(0, -2, 1.9, 12, 0), far(-4, -20), wall(0.3, 0, 0.5)], 'unknown'],
        ['a low step up, then a drop', [UNDER, slab(0.3, -2, 1.9, 12, 0.5), far(-4, -20), wall(0.3, 0, 0.5)], 'drop'],
        ['a drop behind what may be solid', [UNDER, far(-4, -20), { ...wall(0.3), filter: 12 }], 'unknown'],
        ['a drop with what may be ground in it', [UNDER, far(-4, -20), { ...far(0, -1.5), filter: 17 }], 'unknown'],
    ])('%s', (_, solids, kind) => expect(kinds(...solids)).toEqual([kind]));

    it('cuts a side where what it ends at changes, and loses none of it', () => {
        const out = sorted(UNDER, far(-4, -20), upright(0.5, -2, 0.5, 6, -20, 3));
        expect(out.map(e => e.kind)).toEqual(['wall', 'drop']);
        expect(out.map(({ side: [a, b] }) => [a[2], b[2]])).toEqual([[0, 6], [6, 10]]);
    });
    it('puts a mesh where the map places it', () => {
        const { parts, archive } = fakeCollision([UNDER, far(0, 0), wall(0)]);
        const at = (position: Vec3) => fakeMsb(parts.map((p, i) => (i === 2 ? { ...p, position } : p)));
        const kindAt = (position: Vec3) => readCollision(at(position), archive, [EDGE]).sorted([EDGE]).map(e => e.kind);
        expect(kindAt([0.5, 0, 0])).toEqual(['wall']);
        expect(kindAt([9, 0, 0])).toEqual(['unknown']);
    });
    it('is as quick with a triangle that goes on for ever, as a damaged file’s may', () => {
        /* square by square, these would take hours: the test's own timeout is the check */
        expect(kinds(UNDER, far(-4, -20), slab(-1e9, -1e9, 1e9, 1e9, -30))).toEqual(['drop']);
    });
    it('cannot tell where the ground has no way off it', () => {
        const edgeOn: Side = [EDGE[0], EDGE[1], [0, 0]];
        const { parts, archive } = fakeCollision([UNDER, far(-4, -20)]);
        expect(readCollision(fakeMsb(parts), archive, [edgeOn]).sorted([edgeOn]).map(e => e.kind)).toEqual(['unknown']);
    });
    it('is refused when the map bumps into a mesh its archive lacks, unless that stops nobody', () => {
        const { archive } = fakeCollision([UNDER]);
        const read = (filter: number) => readCollision(fakeMsb([{ model: 'h7', type: 5, filter }]), archive, [EDGE]);
        expect(() => read(0)).toThrow("h7, which its archive hasn't");
        expect(() => read(11)).not.toThrow();
    });
});

describe('DES-37: a wall that isn’t there', () => {
    const lane = [slab(0, 0, 20, 3, 0), upright(0, 0, 20, 0, 0, 3), upright(0, 3, 20, 3, 0, 3)];
    const { parts, archive } = fakeCollision(lane);
    it('shuts its passage from wall to wall', () => {
        const [line, ...more] = readCollision(fakeMsb(parts), archive, [EDGE], [[10, 0, 1]]).closed;
        expect(more).toEqual([]);
        expect([line?.[0], line?.[1]].map(p => p?.map(v => Math.round(v * 100) / 100)).sort()).toEqual([[10, 0, 0], [10, 0, 3]]);
    });
    it('has no line where there are no walls to shut', () => expect(readCollision(fakeMsb(parts), archive, [EDGE], [[200, 0, 1]]).closed).toEqual([]));
});

describe('DES-36: whether a file is a collision archive', () => {
    const { archive } = fakeCollision([UNDER, wall(1)]);
    const is = (bytes: Uint8Array) => isCollision(inputFile('x', bytes));
    it('reads the first bytes only', () => {
        let read = 0;
        const file = inputFile('x', archive);
        expect(isCollision({ ...file, read: (at, length) => ((read += length), file.read(at, length)) })).toBe(true);
        expect(read).toBeLessThan(archive.length / 2);
    });
    it('is false, and never an error, for anything else', () => {
        expect(is(new Uint8Array(0))).toBe(false);
        expect(is(new Uint8Array(500).fill(0x42))).toBe(false);
        expect(is(fakeBnd([]))).toBe(false);
        expect(is(archive.slice(0, 0x30))).toBe(false);
        expect(is(archive.slice(0, archive.length - 600))).toBe(false);
        expect(is(fakeBnd([['a.hkx', fakeHavok([UNDER])], ['b.hkx', new Uint8Array(200)]]))).toBe(false);
    });
});
