import type { InputFile } from '@gameslate/sdk';
import type { Vec3 } from '../tools/files.js';
import { PART_WAYS } from '../ways.js';

/*
 * A hand-made disc in the layouts tools/files.ts reads: every shape, name and place here is a test's
 * own, none the game's.
 */

export interface FakeMesh {
    readonly vertices: readonly Vec3[];
    readonly triangles: ReadonlyArray<readonly [number, number, number]>;
}

export interface FakePart {
    readonly model: string;
    /** 8, a walkable mesh, by default */
    readonly type?: number;
    readonly position?: Vec3;
    readonly rotation?: Vec3;
    readonly scale?: Vec3;
    /** its number, which the game's flags and scripts know it by; -1, none, by default */
    readonly id?: number;
    /** the model's place in the list, where it isn't the model's own */
    readonly modelAt?: number;
}

export interface FakeEvent {
    /** 4, a treasure, by default */
    readonly type?: number;
    /** the part it lies on, by its place in the list; -1 for none */
    readonly part: number;
}

export interface FakeRegion {
    /** its number; -1, none, by default */
    readonly id?: number;
    readonly position: Vec3;
}

/** A level rectangle from (x0, z0) to (x1, z1); `y1` is the height at its far x. */
export const slab = (x0: number, z0: number, x1: number, z1: number, y: number, y1 = y): FakeMesh => ({
    vertices: [
        [x0, y, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y, z1],
    ],
    triangles: [
        [0, 1, 2],
        [0, 2, 3],
    ],
});

export const ascii = (text: string): number[] => [...text].map(c => c.charCodeAt(0));

/* big-endian bytes, written at any place */
export class Writer {
    private bytes: number[] = [];
    get length(): number {
        return this.bytes.length;
    }
    put(at: number, values: readonly number[]): void {
        while (this.bytes.length < at + values.length) this.bytes.push(0);
        values.forEach((v, i) => (this.bytes[at + i] = v));
    }
    word(at: number, value: number, float = false): void {
        const view = new DataView(new ArrayBuffer(4));
        if (float) view.setFloat32(0, value);
        else view.setUint32(0, value >>> 0);
        this.put(at, [0, 1, 2, 3].map(i => view.getUint8(i)));
    }
    /** text and its NUL at the end, and where it went */
    text(value: string): number {
        const at = this.length;
        this.put(at, [...ascii(value), 0]);
        return at;
    }
    align(): number {
        while (this.length % 4) this.put(this.length, [0]);
        return this.length;
    }
    done(): Uint8Array {
        return Uint8Array.from(this.bytes);
    }
}

export function fakeNvm({ vertices, triangles }: FakeMesh): Uint8Array {
    const w = new Writer();
    const vertexAt = 0x20;
    const triangleAt = vertexAt + 12 * vertices.length;
    [1, vertices.length, vertexAt, triangles.length, triangleAt].forEach((v, i) => w.word(4 * i, v));
    vertices.forEach((v, i) => v.forEach((n, k) => w.word(vertexAt + 12 * i + 4 * k, n, true)));
    triangles.forEach((t, i) => {
        /* the corners, then three neighbours and the flags, which nothing reads */
        [...t, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff].forEach((n, k) => w.word(triangleAt + 28 * i + 4 * k, n));
    });
    return w.done();
}

/** An archive; `flags` says how long an entry is (0x0e, a shorter one). */
export function fakeBnd(files: ReadonlyArray<readonly [string, Uint8Array]>, flags = 0x2e): Uint8Array {
    const w = new Writer();
    const stride = flags === 0x0e ? 0x14 : 0x18;
    w.put(0, ascii('BND3'));
    w.put(0xc, [flags]);
    w.word(0x10, files.length);
    w.put(0x20, Array.from({ length: files.length * stride }, () => 0));
    files.forEach(([name, data], i) => {
        const entry = 0x20 + stride * i;
        w.word(entry + 4, data.length);
        w.word(entry + 16, w.text(name));
        const at = w.align();
        w.put(at, [...data]);
        w.word(entry + 8, at);
    });
    return w.done();
}

export const MSB_SECTIONS = ['MODEL_PARAM_ST', 'EVENT_PARAM_ST', 'PARTS_PARAM_ST'] as const;

export function fakeMsb(
    parts: readonly FakePart[],
    [modelSection, eventSection, partSection]: readonly [string, string, string] = MSB_SECTIONS,
    events: readonly FakeEvent[] = [],
    regions?: readonly FakeRegion[],
): Uint8Array {
    const w = new Writer();
    const models = [...new Set(parts.map(p => p.model))];
    const section = (name: string, count: number, last: boolean, entry: (i: number, at: number) => void): void => {
        const at = w.align();
        w.put(at, Array.from({ length: 12 + 4 * (count + 1) }, () => 0));
        w.word(at + 4, w.text(name));
        w.word(at + 8, count + 1);
        for (let i = 0; i < count; i++) {
            const e = w.align();
            w.word(at + 12 + 4 * i, e);
            entry(i, e);
        }
        w.word(at + 12 + 4 * count, last ? 0 : w.align());
    };
    section(modelSection, models.length, false, (i, e) => {
        w.word(e, 0x10);
        w.put(e + 0x10, [...ascii(models[i] ?? ''), 0]);
    });
    section(eventSection, events.length, false, (i, e) => {
        const event = events[i];
        if (!event) return;
        w.word(e + 8, event.type ?? 4);
        /* no two at the same offset, as on a disc whose names differ in length */
        const data = 0x20 + 4 * i;
        w.word(e + 0x14, data);
        w.word(e + data, 0);
        w.word(e + data + 4, event.part);
    });
    if (regions)
        section('POINT_PARAM_ST', regions.length, false, (i, e) => {
            const region = regions[i];
            if (!region) return;
            region.position.forEach((v, k) => w.word(e + 0x10 + 4 * k, v, true));
            const data = 0x40 + 4 * i;
            w.word(e + 0x34, data);
            w.word(e + data, region.id ?? -1);
        });
    section(partSection, parts.length, true, (i, e) => {
        const part = parts[i];
        if (!part) return;
        w.word(e + 4, part.type ?? 8);
        w.word(e + 0xc, part.modelAt ?? models.indexOf(part.model));
        const vectors = [part.position ?? [0, 0, 0], part.rotation ?? [0, 0, 0], part.scale ?? [1, 1, 1]];
        vectors.flat().forEach((v, k) => w.word(e + 0x14 + 4 * k, v, true));
        const data = 0x5c + 4 * i;
        w.word(e + 0x58, data);
        w.word(e + data, part.id ?? -1);
        w.word(e, data + 4);
        w.put(e + data + 4, [...ascii(`part${i}`), 0]);
    });
    return w.done();
}

export const inputFile = (name: string, data: Uint8Array): InputFile => ({
    name,
    size: data.length,
    read: (offset, length) => data.slice(offset, offset + length),
});

/** What a block's ways stand on or in, all at one spot: a block without them is no disc's. */
export const WAY_AT: Vec3 = [1, 0, 1];
export function fakeWays(block: string): { parts: FakePart[]; regions: FakeRegion[] } {
    const area = parseInt([...block.matchAll(/\d\d/g)].map(([n]) => Number(n).toString(16).padStart(2, '0')).join(''), 16);
    const { ways, ladders } = PART_WAYS.get(area) ?? { ways: [], ladders: [] };
    const spots = ways.map(w => w.at);
    const ids = [...spots.flatMap(s => ('region' in s ? [s.region] : [])), ...ladders.flatMap(l => [l.top, l.bottom])];
    return {
        parts: spots.flatMap(s => ('object' in s ? [{ model: 'way', type: 1, id: s.object, position: WAY_AT }] : [])),
        regions: ids.map(id => ({ id, position: WAY_AT })),
    };
}

/** A block's two files, one part a mesh. */
export function fakeBlock(block: string, meshes: readonly FakeMesh[], parts?: readonly FakePart[], events?: readonly FakeEvent[]): InputFile[] {
    const name = (i: number): string => `n${i}`;
    const ways = fakeWays(block);
    return [
        inputFile(`mapstudio/${block}.msb`, fakeMsb([...(parts ?? meshes.map((_, i) => ({ model: name(i) }))), ...ways.parts], MSB_SECTIONS, events, ways.regions)),
        inputFile(`${block}/${block}.nvmbnd`, fakeBnd(meshes.map((m, i) => [`N:\\map\\${name(i).toUpperCase()}.nvm`, fakeNvm(m)]))),
    ];
}
