import { describe, expect, it } from 'vitest';
import { fakeHavok, slab, upright } from '../fixtures/fake-disc.js';
import { isHavokMesh, readHavokMeshes } from './havok.js';

const MESHES = [slab(0, 0, 4, 6, 2), upright(1, 2, 3, 4, 0, 5)];
/* the first subpart's place in the fake's data: after the other class's object */
const dataOf = (bytes: Uint8Array): number => new DataView(bytes.buffer).getUint32(0x40 + 2 * 0x30 + 0x14);
const SUBPART = 40;
const changed = (at: number, value: number): Uint8Array => {
    const bytes = fakeHavok(MESHES);
    new DataView(bytes.buffer).setUint32(dataOf(bytes) + SUBPART + at, value);
    return bytes;
};

describe('DES-36: a collision mesh of the disc', () => {
    it('gives every mesh its corners and triangles, and passes over what is of another class', () => {
        const read = readHavokMeshes(fakeHavok(MESHES));
        expect(read.map(m => [...m.corners])).toEqual(MESHES.map(m => m.vertices.flat()));
        expect(read.map(m => [...m.triangles])).toEqual(MESHES.map(m => m.triangles.flatMap(t => [...t, 0])));
    });
    it('is known by its first bytes, and nothing else is read as one', () => {
        const bytes = fakeHavok(MESHES);
        expect(isHavokMesh(bytes)).toBe(true);
        expect(isHavokMesh(bytes.slice(0, 0x20))).toBe(false);
        for (const at of [0, 4, 0xf, 0x10, 0x17]) {
            const other = bytes.slice();
            other[at] = 0x7f;
            expect(isHavokMesh(other), `byte ${at}`).toBe(false);
            expect(() => readHavokMeshes(other)).toThrow('not a Havok 5.5 mesh');
        }
    });
    it('is refused where it says what this reader can’t be right about', () => {
        expect(() => readHavokMeshes(changed(0x24, 1))).toThrow('32-bit');
        expect(() => readHavokMeshes(changed(0xc, 3))).toThrow('corner 3 of 3');
        expect(() => readHavokMeshes(changed(0xc, 0x7fffffff))).toThrow('past its end');
        expect(() => readHavokMeshes(changed(0x18, 0x7fffffff))).toThrow('past its end');
        expect(readHavokMeshes(changed(0x18, 0))).toHaveLength(1);
        const endless = fakeHavok([{ ...slab(0, 0, 4, 6, 2), vertices: [[Infinity, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] }]);
        expect(() => readHavokMeshes(endless)).toThrow('no number');
    });
    it('is refused with no mesh in it, which would read as open air, unless it is a box', () => {
        expect(() => readHavokMeshes(fakeHavok([]))).toThrow('no mesh');
        expect(readHavokMeshes(fakeHavok([], 'hkpBoxShape'))).toEqual([]);
    });
});
