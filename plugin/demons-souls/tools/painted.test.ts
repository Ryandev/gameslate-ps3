import fs from 'node:fs';
import path from 'node:path';
import { decodeHeights, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { colour, fakeFlver, fakeTpf, flat, type FakeSurface } from '../fixtures/fake-chr.js';
import { inputFile } from '../fixtures/fake-disc.js';
import { DES_BLOCKS, type DesBlock } from '../places.js';
import { blockFile, desExtractor } from './assets.js';
import type { Side } from './collision.js';
import type { MsbPart, Triangle, Vec3 } from './files.js';
import { LevelTextures } from './level-textures.js';
import { groundOf, VIEW_H, VIEW_W, type LadderEnds } from './maps.js';
import { HEAD_ROOM, levelPictures, REACH } from './painted.js';
import { rows } from './raster.js';

/* a made-up level of flat squares in one flat colour each: nothing of the game's */
type Square = readonly [x0: number, x1: number, z0: number, z1: number, y: number];
const ground = ([x0, x1, z0, z1, y]: Square): Triangle[] => [
    { at: [[x0, y, z0], [x0, y, z1], [x1, y, z0]], piece: 0 },
    { at: [[x1, y, z0], [x0, y, z1], [x1, y, z1]], piece: 0 },
];
const square = ([x0, x1, z0, z1, y]: Square, more: Partial<FakeSurface> = {}, mix = 0, repeat = 10): FakeSurface => ({
    texture: 'grey',
    vertices: [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x = 0, z = 0]) => ({ at: [x, y, z], normal: [0, 1, 0], uv: [x / repeat, z / repeat], more: [0.5, 0.5], mix })),
    strip: [0, 1, 2, 3],
    palette: [0],
    ...more,
});
const one = (name: string, c: number) => ({ name, width: 4, height: 4, data: flat(c) });
const blocks = (n: number, c: number): number[] => Array.from({ length: n }, () => flat(c)).flat();
const TEXTURES = inputFile('m02/m02_0000.tpf', fakeTpf([one('grey', colour(12, 24, 12)), one('red', colour(31, 0, 0)), one('dark', 0), one('bright', 0xffff),
    { name: 'halves', width: 8, height: 4, data: [...flat(0), ...flat(0xffff)] },
    one('dusk', colour(3, 0, 3)),
    /* half clear all over */
    { name: 'stain', width: 4, height: 4, format: 5, data: [128, 128, 0, 0, 0, 0, 0, 0, ...flat(colour(31, 0, 0))] },
    /* red whole, black halved once, green halved twice, blue at its smaller sizes */
    { name: 'sizes', width: 64, height: 64, data: [...blocks(256, colour(31, 0, 0)), ...blocks(64, 0), ...blocks(16, colour(0, 63, 0)), ...blocks(4 + 1 + 1 + 1, colour(0, 0, 31))] },
]));

/* a ladder far off on either side: a frame wide enough that the squares are small on it, so a test is quick */
const FAR_OFF: LadderEnds = { id: 'l', top: [-60, 0, -60], bottom: [120, 0, 100] };
const PART: MsbPart = { model: 'm1000', type: 0, id: -1, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
interface Shown {
    readonly floors: readonly Square[];
    readonly seen: readonly FakeSurface[];
    readonly bone?: Vec3;
    readonly boneless?: boolean;
    /** another piece's, after this one's in the block */
    readonly others?: readonly FakeSurface[];
    readonly part?: Partial<MsbPart>;
    readonly textures?: InputFile;
    readonly walls?: readonly Side[];
}
function pictures({ floors, seen, bone = [0, 0, 0], boneless = false, others = [], part, textures = TEXTURES, walls = [] }: Shown) {
    const its = groundOf(floors.flatMap(ground), [], [FAR_OFF]);
    const model = inputFile('m02_00_00_00/m1000.flver', fakeFlver(boneless ? [] : [{ name: 'root', translation: bone }], seen));
    const other = inputFile('m02_00_00_00/m2000.flver', fakeFlver([{ name: 'root' }], others));
    const outputs = levelPictures('here', its, [{ ...PART, ...part }, { ...PART, model: 'm2000' }], { pieces: new Map([['m1000', model], ['m2000', other]]), textures: [textures], walls });
    return outputs.map((o: AssetOutput) => {
        if (o.kind !== 'image') throw new Error('not a picture');
        const { pixels, width, height, id } = o;
        const sharp = width / VIEW_W;
        const place = (x: number, z: number): number => (Math.floor((its.frame.ty - its.frame.scale * z) * sharp) * width + Math.floor((its.frame.scale * x + its.frame.tx) * sharp)) * 4;
        return { id, width, height, pixels, scale: its.frame.scale * sharp, at: (x: number, z: number): number[] => [...pixels.subarray(place(x, z), place(x, z) + 4)] };
    });
}
type Shot = ReturnType<typeof pictures>[number];
const only = (shown: Shown): Shot => {
    const [first, ...more] = pictures(shown);
    if (!first || more.length > 0) throw new Error(`${more.length + 1} pictures`);
    return first;
};
const light = ([red = 0, green = 0, blue = 0]: readonly number[]): number => red + green + blue;
const NOTHING = [38, 41, 54, 255];
const FLOOR: Square = [0, 40, 0, 40, 0];

describe('DES-50: a level drawn as the game draws it, in the outline’s own frame', () => {
    it('is a picture a level, under the id of the level’s outline, of the same shape', () => {
        const shots = pictures({ floors: [FLOOR, [0, 40, 0, 40, 20]], seen: [square(FLOOR), square([0, 40, 0, 40, 20])] });
        expect(shots.map(s => s.id)).toEqual(['here.1', 'here.2']);
        for (const { width, height } of shots) expect(width / height).toBeCloseTo(VIEW_W / VIEW_H, 6);
    });
    it('keeps to the frame the pins give the outline', () => {
        const { at } = only({ floors: [FLOOR], seen: [square([0, 20, 0, 40, 0]), square([20, 40, 0, 40, 0], { texture: 'red' })] });
        expect(at(19, 5)[1]).toBeGreaterThan(20);
        expect(at(21, 5)[1]).toBe(0);
        expect(at(100, 5)).toEqual([0, 0, 0, 0]);
    });
    it('puts a piece where its bone and the block put it', () => {
        const { at } = only({ floors: [FLOOR], seen: [square([0, 20, 0, 40, -80])], bone: [0, 90, 0], part: { position: [20, -10, 0] } });
        expect(at(10, 20)).toEqual(NOTHING);
        expect(light(at(30, 20))).toBeGreaterThan(200);
    });
    it('puts a piece where the block does when it has no bones, and by its one bone when its corners name none', () => {
        const half = square([0, 20, 0, 40, 0]);
        const hung = { ...half, onlyBone: 0, palette: [7] };
        const moved = { floors: [FLOOR], part: { position: [20, 0, 0] as const } };
        for (const { at } of [only({ ...moved, seen: [half], boneless: true }), only({ ...moved, seen: [hung] })]) {
            expect(at(10, 20)).toEqual(NOTHING);
            expect(light(at(30, 20))).toBeGreaterThan(200);
        }
        const { at } = only({ floors: [FLOOR], seen: [hung], bone: [20, 0, 0] });
        expect(light(at(30, 20))).toBeGreaterThan(200);
    });
    it('turns a piece as the block does, in degrees', () => {
        const { at } = only({ floors: [FLOOR], seen: [square([-20, 0, 0, 40, 0])], part: { position: [0, 0, 40], rotation: [0, 180, 0] } });
        expect(light(at(10, 20))).toBeGreaterThan(200);
        expect(at(30, 20)).toEqual(NOTHING);
    });
    it('takes the size of a texture that is about as sharp as the picture', () => {
        /* 40 metres are some 420 pixels: of 256 texels, then of 1900 */
        const [near, far] = [10, 4 / 3].map(repeat => only({ floors: [FLOOR], seen: [square(FLOOR, { texture: 'sizes' }, 0, repeat)] }).at(20, 20));
        expect(near?.map(v => v > 0)).toEqual([true, false, false, true]);
        expect(far?.map(v => v > 0)).toEqual([false, true, false, true]);
    });
    it('mixes a second picture in as a corner says', () => {
        const mixed = (mix: number) => only({ floors: [FLOOR], seen: [square(FLOOR, { second: 'red' }, mix)] }).at(20, 20);
        expect(mixed(0)[1]).toBeGreaterThan(20);
        expect(mixed(1)[1]).toBe(0);
        expect(mixed(1)[0]).toBeGreaterThan(100);
    });
    it('lays a mark that is seen through over the ground it lies on', () => {
        const { at } = only({ floors: [FLOOR], seen: [square([0, 20, 0, 40, 0], { texture: 'stain', shader: 'n_blood_alp.mtd' })], others: [square(FLOOR)] });
        const [bare, stained] = [at(30, 20), at(10, 20)];
        expect(stained[1]).toBeGreaterThan(20);
        expect(stained[1]).toBeLessThan((bare[1] ?? 0) * 0.7);
        expect(stained[0]).toBeGreaterThan(bare[0] ?? 0);
    });
    it.each(['n_shaft[dn]_add.mtd', 'n_sky[dn].mtd'])('leaves out a sheet of light and the sky (%s)', shader => {
        expect(only({ floors: [FLOOR], seen: [square(FLOOR, { shader })] }).at(20, 20)).toEqual(NOTHING);
    });
    it('leaves a surface out whose picture is in no archive given', () => {
        expect(only({ floors: [FLOOR], seen: [square(FLOOR, { texture: 'elsewhere' })] }).at(20, 20)).toEqual(NOTHING);
    });
});

describe('DES-51: what stands over the player is cut away', () => {
    it('cuts the roof, and keeps what is under it', () => {
        const { at } = only({ floors: [FLOOR], seen: [square(FLOOR), square(FLOOR, { texture: 'red' }), square([20, 40, 0, 40, HEAD_ROOM + 0.5], { texture: 'red' })].filter((_, i) => i !== 1) });
        expect(at(30, 20)).toEqual(at(10, 20));
        expect(at(30, 20)[1]).toBeGreaterThan(20);
    });
    it('cuts by the ground right there, not by higher ground beside it', () => {
        const ledge: Square = [21, 40, 0, 40, 5];
        const { at } = only({ floors: [[0, 21, 0, 40, 0], ledge], seen: [square(ledge), square([0, 21, 0, 40, 4])] });
        expect(light(at(30, 20))).toBeGreaterThan(200);
        expect(at(18, 20)).toEqual(NOTHING);
    });
    it('leaves out what is seen from behind, as the game does', () => {
        expect(only({ floors: [FLOOR], seen: [square(FLOOR, { strip: [1, 0, 3, 2] })] }).at(20, 20)).toEqual(NOTHING);
    });
});

describe('DES-52: a picture shows no place its outline doesn’t', () => {
    it('has nothing past the ground but the foot of a wall, and that dark', () => {
        /* the game shows ground on every side, far past what can be walked on */
        const { pixels, width, height, scale, at } = only({ floors: [FLOOR], seen: [square([-60, 100, -60, 100, 0])] });
        let shown = 0;
        for (let i = 0; i < width * height; i++) if (pixels[i * 4 + 3] !== 0) shown++;
        expect(shown).toBeGreaterThan((40 * scale) ** 2 * 0.99);
        expect(shown).toBeLessThan(((40 + 2 * REACH) * scale + 2) ** 2);
        expect(light(at(-REACH / 2, 20))).toBeGreaterThan(0);
        expect(light(at(-REACH / 2, 20))).toBeLessThan(light(at(20, 20)) / 2);
    });
    it('is a dark tint where the disc has no picture of the ground, never a hole', () => {
        const { at } = only({ floors: [FLOOR], seen: [square([0, 20, 0, 40, 0])] });
        expect(at(30, 20)).toEqual(NOTHING);
        /* and past the ground, nothing at all */
        expect(at(40.5, 20)).toEqual([0, 0, 0, 0]);
    });
    it('DES-37: has a wall that isn’t there as any wall is, a dark gap in the ground, on its own level alone', () => {
        const wall: Side = [[20, 0, 0], [20, 0, 40], [1, 0]];
        const [low, high] = pictures({ floors: [FLOOR, [0, 40, 0, 40, 20]], seen: [square(FLOOR), square([0, 40, 0, 40, 20])], walls: [wall] });
        if (!low || !high) throw new Error('two levels');
        expect(light(low.at(20, 20))).toBeLessThan(light(low.at(18, 20)) / 2);
        expect(light(low.at(20, 20))).toBeGreaterThan(0);
        expect(high.at(20, 20)).toEqual(high.at(18, 20));
        /* and with another right over it, both */
        const both = pictures({ floors: [FLOOR, [0, 40, 0, 40, 20]], seen: [square(FLOOR), square([0, 40, 0, 40, 20])], walls: [wall, [[20, 20, 0], [20, 20, 40], [1, 0]]] });
        for (const { at } of both) expect(light(at(20, 20))).toBeLessThan(light(at(18, 20)) / 2);
    });
    it('has no level above in a lower one’s picture', () => {
        const [low, high] = pictures({ floors: [FLOOR, [0, 40, 0, 20, 20], [40, 60, 0, 40, 20]], seen: [square(FLOOR), square([0, 60, 0, 40, 20], { texture: 'red' })] });
        expect(low?.at(20, 10)[1]).toBeGreaterThan(20);
        expect(low?.at(50, 20)).toEqual([0, 0, 0, 0]);
        expect(high?.at(50, 20)[1]).toBe(0);
    });
});

describe('DES-53: a picture reads on a phone', () => {
    const over: Shown = { floors: [FLOOR, [0, 40, 0, 10, 20]], seen: [square(FLOOR), square([0, 40, 0, 10, 20])] };
    it('shows the levels below darker than its own', () => {
        const [low, high] = pictures(over);
        if (!low || !high) throw new Error('two levels');
        expect(light(high.at(20, 5))).toBeGreaterThan(200);
        expect(light(high.at(20, 35)) / light(high.at(20, 5))).toBeCloseTo(0.72, 1);
        expect(light(low.at(20, 35))).toBe(light(high.at(20, 5)));
    });
    it('has a shadow at the foot of a fall', () => {
        const [low, high] = pictures(over);
        if (!low || !high) throw new Error('two levels');
        expect(light(high.at(20, 10.3))).toBeLessThan(light(high.at(20, 35)) * 0.75);
        expect(low.at(20, 10.3)).toEqual(low.at(20, 35));
    });
    it('raises the ground the game leaves dark, and holds back what it lights', () => {
        const lit = (texture: string, l: string) => light(only({ floors: [FLOOR], seen: [square(FLOOR, { texture, light: l })] }).at(20, 20)) / 3;
        expect(lit('grey', 'dark')).toBeGreaterThan(60);
        /* smoothly from one of the light's few texels to the next: here halfway between a black one and a white */
        expect(lit('bright', 'halves')).toBeGreaterThan(lit('bright', 'dark') + 10);
        expect(lit('bright', 'halves')).toBeLessThan(lit('bright', 'bright') - 5);
        expect(lit('bright', 'bright')).toBeLessThan(200);
        expect(lit('bright', 'bright')).toBeGreaterThan(lit('grey', 'bright'));
    });
});

describe('DES-53: the colour of the light', () => {
    const lit = (light_: string) => only({ floors: [FLOOR], seen: [square(FLOOR, { light: light_ })] }).at(20, 20);
    it('fades out where the light does, and stays where there is some', () => {
        const [red = 0, green = 0] = lit('dusk');
        expect(red / green).toBeLessThan(1.4);
        const [more = 0, less = 0] = lit('red');
        expect(more / less).toBeGreaterThan(1.7);
    });
});

describe('a world’s textures', () => {
    const sizes = [...flat(colour(31, 0, 0)), ...flat(colour(31, 0, 0)), ...flat(colour(31, 0, 0)), ...flat(colour(31, 0, 0)), ...flat(colour(0, 63, 0)), ...flat(colour(0, 0, 31)), ...flat(0xffff)];
    const reads: number[] = [];
    const archive = (data: readonly number[]): LevelTextures => {
        const file = inputFile('m02/m02_0000.tpf', fakeTpf([one('other', 0), { name: 'halved', width: 8, height: 8, data }]));
        return new LevelTextures([{ ...file, read: (at, length) => (reads.push(length), file.read(at, length)) }]);
    };
    it('refuses a file that is no archive, and a size no texture on the disc has, before anything is set aside for it', () => {
        expect(() => new LevelTextures([inputFile('m02/m02_0000.tpf', new Uint8Array(64))])).toThrow('m02/m02_0000.tpf: not a texture archive');
        const huge = new LevelTextures([inputFile('m02/m02_0000.tpf', fakeTpf([{ name: 'huge', width: 65_532, height: 65_532, data: flat(0xffff) }]))]);
        expect(() => huge.picture('huge', 0)).toThrow('texture huge: 65532 by 65532, more than any on the disc');
    });
    it('reads only the size asked for', () => {
        const textures = archive(sizes);
        reads.length = 0;
        const half = textures.picture('halved', 1);
        expect([half.width, half.height, ...half.pixels.subarray(0, 3)]).toEqual([4, 4, 0, 255, 0]);
        expect(reads).toEqual([8]);
        expect(textures.picture('halved', 1)).toBe(half);
        expect([...textures.picture('halved', 0).pixels.subarray(0, 3)]).toEqual([255, 0, 0]);
        /* no smaller than the disc has */
        expect([...textures.picture('halved', 9).pixels.subarray(0, 3)]).toEqual([255, 255, 255]);
    });
    it('reads one that isn’t a run of halves whole', () => {
        const textures = archive([...sizes.slice(0, 32), ...sizes.slice(0, 32)]);
        expect(textures.picture('halved', 2).width).toBe(8);
    });
    it('knows which it has', () => {
        expect(archive(sizes).sizeOf('elsewhere')).toBeUndefined();
        expect(() => archive(sizes).picture('elsewhere', 0)).toThrow('no texture elsewhere');
    });
});

/*
 * On the player's own disc (assets.test.ts has what DES_MAP is): each picture against the ground its outline is drawn from,
 * pixel by pixel.
 */
const DES_MAP = process.env.DES_MAP;
/* the most of a level's ground, its lower levels' included, that the level's models leave bare: stairs, lifts and bridges that are objects */
const MOST_BARE = 0.12;
/* `row`s of a mask with each run of ones `room` longer at both ends, along (`step` 1) or down (`step` the width) */
function widened(mask: Uint8Array, width: number, step: number, room: number): Uint8Array {
    const out = new Uint8Array(mask.length);
    for (let i = 0; i < mask.length; i++) {
        if (mask[i] === 0) continue;
        for (let k = -room; k <= room; k++) {
            const j = i + k * step;
            if (step !== 1 || Math.floor(j / width) === Math.floor(i / width)) out[j] = 1;
        }
    }
    return out;
}
describe.runIf(DES_MAP)('DES-50, DES-52: the pictures of the disc', () => {
    const inputs = (block: DesBlock): InputFile[] => {
        const name = blockFile(block.area);
        const folder = (dir: string, ending: string): string[] => fs.readdirSync(path.join(DES_MAP ?? '', dir)).filter(f => f.endsWith(ending)).map(f => `${dir}/${f}`);
        const files = [`mapstudio/${name}.msb`, `${name}/${name}.nvmbnd`, ...folder(name, '.hkxfilebnd'), ...folder(name, '.flver'), ...folder(name.slice(0, 3), '.tpf')];
        return files.map(f => inputFile(f, fs.readFileSync(path.join(DES_MAP ?? '', f))));
    };
    const scaleOf = (outputs: readonly AssetOutput[]): number => {
        const [scale] = outputs.flatMap(o => (o.kind === 'location' ? (o.location.map?.layers ?? []) : [])).map(l => l.affine[0]);
        if (scale === undefined) throw new Error('a map of no layers');
        return scale;
    };
    it.each(DES_BLOCKS)('$name: each covers its outline’s ground, and nothing past a wall’s foot', block => {
        const files = inputs(block);
        const outline = desExtractor().buildAsset(`map.${block.id}`, files);
        const scale = scaleOf(outline);
        const heights = outline.flatMap(o => (o.kind === 'floorplan' && o.drawing.heights ? [{ id: o.id, ...decodeHeights(o.drawing.heights.data) }] : []));
        const shots = desExtractor().buildAsset(`painted.${block.id}`, files).flatMap(o => (o.kind === 'image' ? [o] : []));
        expect(shots.map(s => s.id)).toEqual(heights.map(h => h.id));
        shots.forEach(({ pixels, width, height }, level) => {
            const sharp = width / VIEW_W;
            /* the ground, then all within a wall's foot of it: a square about each pixel, a little more than a round one */
            const ground = new Uint8Array(width * height);
            const { triangles } = heights[level] ?? { triangles: [] };
            for (let t = 0; t < triangles.length; t += 9) {
                const [ax = 0, ay = 0, , bx = 0, by = 0, , cx = 0, cy = 0] = triangles.slice(t, t + 9);
                rows({ x0: 0, y0: 0, w: width, h: height }, ax * sharp, ay * sharp, bx * sharp, by * sharp, cx * sharp, cy * sharp, (row, from, to) => ground.fill(1, row + from, row + to + 1));
            }
            const room = Math.ceil(REACH * scale * sharp) + 1;
            const near = widened(widened(ground, width, 1, room), width, width, room);
            let [bare, own, past, holes] = [0, 0, 0, 0];
            for (let i = 0; i < width * height; i++) {
                const shown = pixels[i * 4 + 3] !== 0;
                if (shown && near[i] === 0) past++;
                if (ground[i] === 0) continue;
                own++;
                if (!shown) holes++;
                else if (NOTHING.every((v, k) => pixels[i * 4 + k] === v)) bare++;
            }
            expect({ past, holes }, `${block.id}.${level + 1}`).toEqual({ past: 0, holes: 0 });
            expect(bare / own, `${block.id}.${level + 1}`).toBeLessThan(MOST_BARE);
        });
    }, 120_000);
});
