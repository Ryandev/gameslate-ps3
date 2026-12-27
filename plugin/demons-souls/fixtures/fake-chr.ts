import type { Vec3 } from '../tools/files.js';
import { ascii, fakeBnd, Writer } from './fake-disc.js';

/* Hand-made characters and loading screens in the layouts tools/flver.ts and tools/textures.ts read: every shape,
 * name and colour is a test's own, none the game's. */

/** A 16-bit colour: 5 bits of red, 6 of green, 5 of blue. */
export const colour = (r: number, g: number, b: number): number => (r << 11) | (g << 5) | b;

/** A DXT1 block of one colour. */
export const flat = (c: number): number[] => [c & 255, c >> 8, c & 255, c >> 8, 0, 0, 0, 0];

export interface FakeTexture {
    readonly name: string;
    readonly width: number;
    readonly height: number;
    readonly data: readonly number[] | Uint8Array;
    /** 0, DXT1, by default */
    readonly format?: number;
}

export function fakeTpf(textures: readonly FakeTexture[]): Uint8Array {
    const w = new Writer();
    w.put(0, ascii('TPF'));
    w.word(8, textures.length);
    w.put(0x10, Array.from({ length: textures.length * 0x20 }, () => 0));
    const at = (i: number) => 0x10 + i * 0x20;
    textures.forEach((t, i) => {
        w.put(at(i) + 8, [t.format ?? 0]);
        w.put(at(i) + 0xc, [t.width >> 8, t.width & 255, t.height >> 8, t.height & 255]);
        w.word(at(i) + 0x18, w.text(t.name));
        w.word(at(i) + 4, t.data.length);
    });
    /* the pictures go last, laid end to end: a screen's is too long for a Writer */
    const head = w.align();
    let end = head;
    textures.forEach((t, i) => {
        w.word(at(i), end);
        end += t.data.length;
    });
    const out = new Uint8Array(end);
    out.set(w.done());
    let from = head;
    for (const t of textures) {
        out.set(t.data, from);
        from += t.data.length;
    }
    return out;
}

export interface FakeBone {
    readonly name: string;
    readonly parent?: number;
    readonly translation?: Vec3;
    readonly rotation?: Vec3;
}

export interface FakeSurface {
    /** the picture its material names; none by default */
    readonly texture?: string;
    readonly vertices: ReadonlyArray<{
        readonly at: Vec3;
        readonly normal?: Vec3;
        readonly uv?: readonly [number, number];
        /** places in `palette` */
        readonly bones?: readonly number[];
        readonly weights?: readonly number[];
        /** its place on the `second` picture or the `light`, and how much of the second it shows, 0 to 1 */
        readonly more?: readonly [number, number];
        readonly mix?: number;
    }>;
    /** a level piece's: a picture mixed into its own, the light baked for it, its shader's name */
    readonly second?: string;
    readonly light?: string;
    readonly shader?: string;
    /** strips, one after another, 0xffff between two */
    readonly strip: readonly number[];
    readonly palette?: readonly number[];
    /** the corners hold no bones of their own, and all hang from this one */
    readonly onlyBone?: number;
}

const CORNER_BYTES = 40;
const half = (n: number): number[] => [(n >> 8) & 255, n & 255];

/** A model of these bones and surfaces, a material each. */
export function fakeFlver(bones: readonly FakeBone[], surfaces: readonly FakeSurface[]): Uint8Array {
    const w = new Writer();
    const [materialAt, boneAt, meshAt] = [0x80, 0x80 + 0x20 * surfaces.length, 0x80 + 0x20 * surfaces.length + 0x80 * bones.length];
    w.put(0, ascii('FLVER'));
    w.word(0x18, surfaces.length);
    w.word(0x1c, bones.length);
    w.word(0x20, surfaces.length);
    w.put(meshAt, Array.from({ length: 0x64 * surfaces.length }, () => 0));
    const wide = (text: string): number => {
        const at = w.align();
        w.put(at, [...[...text].flatMap(c => half(c.charCodeAt(0))), 0, 0]);
        return at;
    };
    bones.forEach((b, i) => {
        const at = boneAt + 0x80 * i;
        w.word(at + 0xc, wide(b.name));
        (b.translation ?? [0, 0, 0]).forEach((n, k) => w.word(at + 4 * k, n, true));
        (b.rotation ?? [0, 0, 0]).forEach((n, k) => w.word(at + 0x10 + 4 * k, n, true));
        w.put(at + 0x1c, half(b.parent ?? 0xffff));
        [0, 1, 2].forEach(k => w.word(at + 0x20 + 4 * k, 1, true));
    });
    surfaces.forEach((s, i) => {
        /* a bump map before the colours, as a character's materials have */
        const worn = [[s.texture, 'g_Diffuse'], [s.second, 'g_Diffuse_2'], [s.light, 'g_Lightmap']];
        const named = s.texture === undefined ? [] : [['N:\\x\\bumps.tga', 'g_Bumpmap'], ...worn.flatMap(([name, use]) => (name === undefined ? [] : [[`N:\\x\\${name}.tga`, use]]))];
        const textures = w.align();
        w.put(textures, Array.from({ length: 0x10 * (named.length + 1) }, () => 0));
        w.put(textures, [named.length]);
        named.forEach(([path = '', use = ''], k) => {
            w.word(textures + 0x10 * (k + 1), wide(path));
            w.word(textures + 0x10 * (k + 1) + 4, wide(use));
        });
        /* where, normal, bones, weights, picture: [offset, use] */
        const members = [[0, 0], [12, 3], ...(s.onlyBone === undefined ? [[16, 2], [20, 1]] : []), [28, 5, s.second !== undefined || s.light !== undefined ? 0x16 : 0x15], [36, 10]];
        const layout = w.align();
        w.put(layout, Array.from({ length: 0x10 + 0x14 * members.length }, () => 0));
        w.put(layout, half(members.length));
        members.forEach(([at = 0, use = 0, type = 0], k) => {
            w.word(layout + 0x10 + 0x14 * k + 4, at);
            w.word(layout + 0x10 + 0x14 * k + 8, type);
            w.word(layout + 0x10 + 0x14 * k + 0xc, use);
        });
        w.word(materialAt + 0x20 * i + 4, wide(s.shader ?? 'plain.mtd'));
        w.word(materialAt + 0x20 * i + 8, textures);
        w.word(materialAt + 0x20 * i + 0xc, layout);
    });
    const data = w.align();
    w.word(0xc, data);
    surfaces.forEach((s, i) => {
        const at = meshAt + 0x64 * i;
        w.put(at + 1, [i]);
        w.word(at + 4, s.strip.length);
        w.word(at + 8, s.vertices.length);
        w.put(at + 0xc, half(s.onlyBone ?? 0));
        Array.from({ length: 28 }, (_, k) => w.put(at + 0xe + 2 * k, half(s.palette?.[k] ?? 0xffff)));
        w.word(at + 0x4c, w.align() - data);
        w.put(w.length, s.strip.flatMap(half));
        const from = w.align();
        w.word(at + 0x50, s.vertices.length * CORNER_BYTES);
        w.word(at + 0x54, from - data);
        s.vertices.forEach((v, k) => {
            const corner = from + CORNER_BYTES * k;
            v.at.forEach((n, j) => w.word(corner + 4 * j, n, true));
            w.put(corner + 12, [...(v.normal ?? [0, 0, -1]).map(n => n * 127 + 127), 0]);
            w.put(corner + 16, [0, 1, 2, 3].map(j => v.bones?.[j] ?? 0));
            w.put(corner + 20, [0, 1, 2, 3].flatMap(j => half(Math.round((v.weights?.[j] ?? (j === 0 ? 1 : 0)) * 0x7fff))));
            w.put(corner + 28, [...(v.uv ?? [0, 0]), ...(v.more ?? [0, 0])].flatMap(n => half(Math.round(n * 1024))));
            w.put(corner + 36, [0, 0, 0, Math.round((v.mix ?? 0) * 255)]);
        });
    });
    return w.done();
}

/** An upright board that faces as the game's models do, down z, in one picture. */
export const board = (texture: string | undefined, [x0, x1]: readonly [number, number] = [-1, 1], height = 2, z = 0): FakeSurface => ({
    texture,
    vertices: [
        { at: [x0, 0, z], uv: [0, 1] },
        { at: [x1, 0, z], uv: [1, 1] },
        { at: [x0, height, z], uv: [0, 0] },
        { at: [x1, height, z], uv: [1, 0] },
    ],
    strip: [0, 1, 2, 3],
    palette: [0],
});

/** A character's archive: its model and the pictures it wears. */
export const fakeChr = (model: Uint8Array, textures: readonly FakeTexture[]): Uint8Array =>
    fakeBnd([
        ['N:\\chr\\c0000.hkx', Uint8Array.of(1)],
        ['N:\\chr\\c0000.tpf', fakeTpf(textures)],
        ['N:\\chr\\c0000.flver', model],
    ]);

const SHEET = 1024;
/** A loading screen's archive, `at` giving the colour of each place of the picture the game shows. */
export function fakeScreen(name: string, at: (x: number, y: number) => number): Uint8Array {
    const data = new Uint8Array((SHEET * SHEET) / 2);
    for (let y = 0; y < SHEET; y += 4)
        for (let x = 0; x < SHEET; x += 4) {
            /* the foot of the sheet holds the screen's last columns, each a row, read from its right end */
            const c = y < 719 ? at(x + 2, y + 2) : y >= 724 && x < 719 ? at(SHEET + y + 2 - 725, 718 - (x + 2)) : 0;
            data.set(flat(c), ((y / 4) * (SHEET / 4) + x / 4) * 8);
        }
    return fakeTpf([{ name, width: SHEET, height: SHEET, data }]);
}

/** The sheets of the menu's pictures that the game's screen is drawn from (tools/on-screen.ts), as large as the disc's. */
export const MENU_SHEETS = [['menu00', 512, 512], ['menu08', 1024, 512], ['menu11', 1024, 512], ['icon00', 1024, 1024], ['icon10', 1024, 1024], ['icon20', 1024, 512]] as const;
/** The red of each, of 31. */
export const menuRed = (sheet: string): number => 4 + MENU_SHEETS.findIndex(([name]) => name === sheet) * 4;
/** The menu's archive, each sheet one red. */
export const fakeMenu = (without?: string): Uint8Array =>
    fakeTpf(
        MENU_SHEETS.filter(([name]) => name !== without).map(([name, width, height]) => ({
            name,
            width,
            height,
            data: Array.from({ length: (width * height) / 16 }, () => flat(colour(menuRed(name), 0, 0))).flat(),
        })),
    );
