import { describe, expect, it } from 'vitest';
import { fakeBnd, fakeMsb, fakeNvm, MSB_SECTIONS, type FakeEvent, type FakeRegion, slab } from '../fixtures/fake-disc.js';
import { readBnd, readFloor, readMsb, readNvm, readRegions, readTreasures, type Vec3 } from './files.js';

const NO_ID = 0xffffffff;
const floorOf = (msb: Uint8Array, files: ReadonlyArray<readonly [string, Uint8Array]>) => readFloor(msb, fakeBnd(files));
const close = (got: Vec3 | undefined, want: Vec3) => want.forEach((v, i) => expect(got?.[i]).toBeCloseTo(v, 4));

describe("DES-18: the disc's map files", () => {
    it('reads an archive by its files’ names, without their folders and extensions', () => {
        const files = readBnd(fakeBnd([['N:\\a\\One.nvm', Uint8Array.of(1, 2)], ['Two.nvm', Uint8Array.of(3)]]));
        expect([...files].map(([name, data]) => [name, [...data]])).toEqual([['one', [1, 2]], ['two', [3]]]);
    });
    it('reads a mesh’s triangles corner by corner', () =>
        expect(readNvm(fakeNvm(slab(1, 2, 3, 4, 5, 6)))).toEqual([
            [[1, 5, 2], [3, 6, 2], [3, 6, 4]],
            [[1, 5, 2], [3, 6, 4], [1, 5, 4]],
        ]));
    it('reads each part with its own model, kind and place, past a section with none', () =>
        expect(
            readMsb(fakeMsb([{ model: 'A', type: 0 }, { model: 'B', position: [1, 2, 3], rotation: [4, 5, 6], scale: [7, 8, 9], id: 1_975 }])),
        ).toEqual([
            { type: 0, model: 'a', id: NO_ID, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            { type: 8, model: 'b', id: 1_975, position: [1, 2, 3], rotation: [4, 5, 6], scale: [7, 8, 9] },
        ]));
    /* where the corner (1, 0, 0) or (0, 0, 1) of a mesh goes */
    it.each<[string, { position?: Vec3; rotation?: Vec3; scale?: Vec3 }, Vec3, Vec3]>([
        ['moved', { position: [10, 20, 30] }, [1, 0, 0], [11, 20, 30]],
        ['scaled, then moved', { position: [10, 0, 0], scale: [3, 1, 1] }, [1, 0, 0], [13, 0, 0]],
        ['turned about y', { rotation: [0, 90, 0] }, [1, 0, 0], [0, 0, -1]],
        ['turned about z', { rotation: [0, 0, 90] }, [1, 0, 0], [0, 1, 0]],
        ['turned about x', { rotation: [90, 0, 0] }, [0, 0, 1], [0, -1, 0]],
        ['turned about x before z', { rotation: [90, 0, 90] }, [0, 0, 1], [1, 0, 0]],
        ['turned about z before y', { rotation: [0, 90, 90] }, [0, 1, 0], [0, 0, 1]],
    ])('places a part %s', (_, part, corner, want) => {
        const mesh = { vertices: [corner, [0, 0, 0], [5, 5, 5]] as const, triangles: [[0, 1, 2]] as const };
        close(floorOf(fakeMsb([{ model: 'n0', ...part }]), [['n0.nvm', fakeNvm(mesh)]])[0]?.at[0], want);
    });
    it('takes the walkable parts alone, each a piece', () => {
        const floor = floorOf(fakeMsb([{ model: 'wall', type: 0 }, { model: 'n0' }, { model: 'n0', position: [100, 0, 0] }]), [
            ['n0.nvm', fakeNvm(slab(0, 0, 1, 1, 0))],
        ]);
        expect(floor.map(t => [t.piece, t.at[0][0]])).toEqual([[0, 0], [0, 0], [1, 100], [1, 100]]);
    });

    const mesh = fakeNvm(slab(0, 0, 1, 1, 0));
    const cut = (bytes: Uint8Array, n: number) => bytes.slice(0, bytes.length - n);
    it.each<[string, () => unknown, RegExp]>([
        ['another file', () => readBnd(Uint8Array.from({ length: 64 }, () => 65)), /BND3/],
        ['an archive cut short', () => readBnd(cut(fakeBnd([['a', mesh]]), 1)), /past its end/],
        ['two files of one name', () => readBnd(fakeBnd([['a.nvm', mesh], ['b\\a.nvm', mesh]])), /one name/],
        ['a mesh cut short', () => readNvm(cut(mesh, 28)), /past its end/],
        ['a corner that isn’t there', () => readNvm(fakeNvm({ vertices: [[0, 0, 0]], triangles: [[0, 0, 1]] })), /corner 1 of 1/],
        ['a height that is no number', () => readNvm(fakeNvm(slab(0, 0, 1, 1, NaN))), /no number/],
        ['a mesh the archive hasn’t', () => floorOf(fakeMsb([{ model: 'n1' }]), [['n0.nvm', mesh]]), /n1/],
        ['a section listed twice', () => readMsb(fakeMsb([{ model: 'n0' }], ['MODEL_PARAM_ST', 'MODEL_PARAM_ST', 'PARTS_PARAM_ST'])), /listed twice/],
        ['a block with no models', () => readMsb(fakeMsb([{ model: 'n0' }], ['OTHER', 'EVENT_PARAM_ST', 'PARTS_PARAM_ST'])), /no models or no parts/],
        ['a block with no parts', () => readMsb(fakeMsb([{ model: 'n0' }], ['MODEL_PARAM_ST', 'EVENT_PARAM_ST', 'OTHER'])), /no models or no parts/],
        ['a part of a model not listed', () => readMsb(fakeMsb([{ model: 'n0', modelAt: 1 }])), /part of no model/],
        ['a block with no floor', () => floorOf(fakeMsb([{ model: 'n0', type: 0 }]), [['n0.nvm', mesh]]), /no walkable floor/],
    ])('refuses %s', (_, read, message) => expect(read).toThrow(message));
});

describe('DES-32: the regions a block has', () => {
    const regions = (...list: FakeRegion[]) => readRegions(fakeMsb([{ model: 'n0' }], MSB_SECTIONS, [], list));
    it('are known by their numbers, each where it is, those of one number together', () =>
        expect([...regions({ id: 2_000, position: [1, 2, 3] }, { position: [9, 9, 9] }, { id: 2_001, position: [4, 5, 6] }, { id: 2_000, position: [7, 8, 9] })]).toEqual([
            [2_000, [[1, 2, 3], [7, 8, 9]]],
            [2_001, [[4, 5, 6]]],
        ]));
    it('refuse a block with no list of them', () => expect(() => readRegions(fakeMsb([{ model: 'n0' }]))).toThrow(/no regions/));
});

describe('DES-23: the treasures a block places', () => {
    const PARTS = [{ model: 'n0', id: 1 }, { model: 'body', type: 1, position: [1, 2, 3] as const, id: 10_241 }, { model: 'body', type: 1, position: [4, 5, 6] as const, id: 10_300 }, { model: 'body', type: 9, position: [7, 8, 9] as const, id: 10_301 }];
    const treasures = (...events: FakeEvent[]) => readTreasures(fakeMsb(PARTS, MSB_SECTIONS, events));
    it('lie where the part they are on stands, and are numbered as it is', () =>
        expect(treasures({ part: 2 }, { part: 1 })).toEqual([
            { position: [4, 5, 6], id: 10_300 },
            { position: [1, 2, 3], id: 10_241 },
        ]));
    it('are none of the other events', () => expect(treasures(...[0, 1, 2, 3, 5, 6].map(type => ({ type, part: 99 })), { part: 1 })).toHaveLength(1));
    it('leave out one on no part, and one parked on what is no object', () => expect(treasures({ part: -1 }, { part: 3 })).toEqual([]));
    it.each<[string, () => unknown, RegExp]>([
        ['one on a part that isn’t there', () => treasures({ part: 4 }), /part the block has not/],
        ['a block with no events', () => readTreasures(fakeMsb(PARTS, ['MODEL_PARAM_ST', 'OTHER', 'PARTS_PARAM_ST'])), /no events or no parts/],
        ['a block with no parts', () => readTreasures(fakeMsb(PARTS, ['MODEL_PARAM_ST', 'EVENT_PARAM_ST', 'OTHER'])), /no events or no parts/],
    ])('refuse %s', (_, read, message) => expect(read).toThrow(message));
});
