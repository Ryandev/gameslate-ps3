/*
 * Three of the disc's map formats, big-endian, read by a reader of our own: BND3 (an archive), MSB (what
 * a block places, and where) and NVM (a walkable mesh). Layout facts from SoulsFormats' and
 * soulstruct's descriptions of them, checked against all 20 blocks of the player's disc; no code
 * from either (data-licensing.md).
 */

import type { InputFile } from '@mabelguide/sdk';

export type Vec3 = readonly [number, number, number];

/** A walkable triangle in the block's world, and which piece of floor it is part of. */
export interface Triangle {
    readonly at: readonly [Vec3, Vec3, Vec3];
    readonly piece: number;
}

/** Reads a file big-endian; past its end throws, naming the file's kind. */
export class Reader {
    private readonly view: DataView;
    constructor(
        readonly bytes: Uint8Array,
        private readonly what: string,
    ) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    private within(at: number, length: number): void {
        if (at < 0 || at + length > this.bytes.length) throw new Error(`${this.what}: 0x${at.toString(16)} is past its end`);
    }
    u32(at: number): number {
        this.within(at, 4);
        return this.view.getUint32(at);
    }
    u16(at: number): number {
        this.within(at, 2);
        return this.view.getUint16(at);
    }
    i16(at: number): number {
        this.within(at, 2);
        return this.view.getInt16(at);
    }
    u8(at: number): number {
        this.within(at, 1);
        return this.view.getUint8(at);
    }
    f32(at: number): number {
        this.within(at, 4);
        const value = this.view.getFloat32(at);
        if (!Number.isFinite(value)) throw new Error(`${this.what}: no number at 0x${at.toString(16)}`);
        return value;
    }
    vec3(at: number): Vec3 {
        return [this.f32(at), this.f32(at + 4), this.f32(at + 8)];
    }
    /** ASCII up to a NUL: the model names, lower-cased; a name in Japanese keeps its bytes as signs */
    name(at: number): string {
        let end = at;
        while (this.within(end, 1), this.bytes[end] !== 0) end++;
        return Array.from(this.bytes.subarray(at, end), b => String.fromCharCode(b))
            .join('')
            .toLowerCase();
    }
    /** as `name`, two bytes a letter */
    wideName(at: number): string {
        let out = '';
        for (let i = at; this.u16(i) !== 0; i += 2) out += String.fromCharCode(this.u16(i));
        return out.toLowerCase();
    }
    slice(at: number, length: number): Uint8Array {
        this.within(at, length);
        return this.bytes.subarray(at, at + length);
    }
}

/* its first four bytes, "BND3" */
const BND = { magic: 0x424e4433, flags: 0xc, count: 0x10, entries: 0x20, size: 4, data: 8, name: 16 } as const;
/* what an entry takes, by the archive's flags: with its size said twice, or once */
const BND_STRIDE: Readonly<Record<number, number>> = { 0x2e: 0x18, 0x0e: 0x14 };

/** A BND3 archive's files, each by the last part of its path, and where its bytes are. */
export function listBnd(bytes: Uint8Array): Array<{ name: string; bytes: Uint8Array }> {
    const r = new Reader(bytes, 'BND3 archive');
    if (r.u32(0) !== BND.magic) throw new Error('not a BND3 archive');
    const stride = BND_STRIDE[r.u8(BND.flags)];
    if (stride === undefined) throw new Error(`BND3 archive: flags 0x${r.u8(BND.flags).toString(16)}`);
    return Array.from({ length: r.u32(BND.count) }, (_, i) => {
        const at = BND.entries + i * stride;
        const path = r.name(r.u32(at + BND.name));
        return { name: path.slice(path.lastIndexOf('\\') + 1), bytes: r.slice(r.u32(at + BND.data), r.u32(at + BND.size)) };
    });
}

/** The first `length` bytes of each file of a BND3 archive, without reading the rest; undefined for a file that isn't one. */
export function bndHeads(file: InputFile, length: number): Uint8Array[] | undefined {
    const within = (at: number, bytes: number): boolean => at + bytes <= file.size;
    if (!within(0, BND.entries)) return undefined;
    const top = new Reader(file.read(0, BND.entries), 'BND3 archive');
    const [stride, count] = [BND_STRIDE[top.u8(BND.flags)], top.u32(BND.count)];
    if (top.u32(0) !== BND.magic || stride === undefined || !within(BND.entries, count * stride)) return undefined;
    const entries = new Reader(file.read(BND.entries, count * stride), 'BND3 archive');
    const starts = Array.from({ length: count }, (_, i) => entries.u32(i * stride + BND.data));
    return starts.every(at => within(at, length)) ? starts.map(at => file.read(at, length)) : undefined;
}

/** A BND3 archive's files by name, without its extension. */
export function readBnd(bytes: Uint8Array): Map<string, Uint8Array> {
    const files = new Map<string, Uint8Array>();
    for (const f of listBnd(bytes)) {
        const name = f.name.replace(/\.[a-z0-9]+$/, '');
        if (files.has(name)) throw new Error('BND3 archive: two files of one name');
        files.set(name, f.bytes);
    }
    return files;
}

const NVM = { vertices: 4, vertexAt: 8, triangles: 12, triangleAt: 16, vertexBytes: 12, triangleBytes: 28 } as const;

/** An NVM mesh's triangles, in the mesh's own space. */
export function readNvm(bytes: Uint8Array): Array<[Vec3, Vec3, Vec3]> {
    const r = new Reader(bytes, 'NVM mesh');
    const [vertices, vertexAt] = [r.u32(NVM.vertices), r.u32(NVM.vertexAt)];
    const corner = (at: number): Vec3 => {
        const i = r.u32(at);
        if (i >= vertices) throw new Error(`NVM mesh: corner ${i} of ${vertices}`);
        return r.vec3(vertexAt + i * NVM.vertexBytes);
    };
    return Array.from({ length: r.u32(NVM.triangles) }, (_, i) => {
        const at = r.u32(NVM.triangleAt) + i * NVM.triangleBytes;
        return [corner(at), corner(at + 4), corner(at + 8)];
    });
}

/** A part a block places: its kind, the model it's drawn from, and where. */
export interface MsbPart {
    readonly type: number;
    readonly model: string;
    /** its number, which the part's script calls it by; most have none (0xffffffff) */
    readonly id: number;
    readonly position: Vec3;
    /** degrees */
    readonly rotation: Vec3;
    readonly scale: Vec3;
}

export const PART_PIECE = 0;
export const PART_NAVMESH = 8;
/** A part that is an object. The game parks what isn't there to be taken, or not yet, on a dummy, another type. */
export const PART_OBJECT = 1;
const SECTION = { name: 4, count: 8, offsets: 12 } as const;
const PART = { type: 4, model: 0xc, position: 0x14, rotation: 0x20, scale: 0x2c } as const;
const MODELS = 'model_param_st';
const PARTS = 'parts_param_st';
const EVENTS = 'event_param_st';
const POINTS = 'point_param_st';
/* a treasure's own data hangs off its event: the part it lies on; a part's off the part: its number */
const EVENT = { type: 8, data: 0x14 } as const;
const TREASURE = { type: 4, part: 4 } as const;
const ENTITY = { data: 0x58, id: 0 } as const;
/** A part that is ground and walls to bump into: a mesh of the block's collision, and a byte that says what it is solid to. */
const PART_COLLISION = 5;
const COLLISION = { data: 0x5c, filter: 0 } as const;
/* a region's place, and where its number is */
const POINT = { position: 0x10, data: 0x34 } as const;
/** No part. */
const NONE = 0xffffffff;

function sections(r: Reader): Map<string, number[]> {
    const out = new Map<string, number[]>();
    let at = 0;
    do {
        /* the count takes in the offset of the next section, which ends the list */
        const entries = r.u32(at + SECTION.count) - 1;
        const offset = (i: number) => r.u32(at + SECTION.offsets + 4 * i);
        const name = r.name(r.u32(at + SECTION.name));
        if (out.has(name)) throw new Error('MSB: a section is listed twice');
        out.set(name, Array.from({ length: entries }, (_, i) => offset(i)));
        at = offset(entries);
    } while (at !== 0);
    return out;
}

const entityId = (r: Reader, part: number): number => r.u32(part + r.u32(part + ENTITY.data) + ENTITY.id);

/** The parts an MSB places. */
export function readMsb(bytes: Uint8Array): MsbPart[] {
    const r = new Reader(bytes, 'MSB');
    const all = sections(r);
    const [models, parts] = [all.get(MODELS), all.get(PARTS)];
    if (!models || !parts) throw new Error('MSB: no models or no parts');
    const names = models.map(at => r.name(at + r.u32(at)));
    return parts.map(at => {
        const model = names[r.u32(at + PART.model)];
        if (model === undefined) throw new Error('MSB: a part of no model');
        return {
            type: r.u32(at + PART.type),
            model,
            id: entityId(r, at),
            position: r.vec3(at + PART.position),
            rotation: r.vec3(at + PART.rotation),
            scale: r.vec3(at + PART.scale),
        };
    });
}

/** The collision an MSB places, each with what it is solid to (collision.ts has the numbers). */
export function readCollisionParts(bytes: Uint8Array): Array<MsbPart & { readonly filter: number }> {
    const r = new Reader(bytes, 'MSB');
    const parts = sections(r).get(PARTS) ?? [];
    return readMsb(bytes).flatMap((part, i) => {
        const at = parts[i];
        return part.type === PART_COLLISION && at !== undefined ? [{ ...part, filter: r.u8(at + r.u32(at + COLLISION.data) + COLLISION.filter) }] : [];
    });
}

export const PART_CHARACTER = 2;
const CHARACTER_ROW = { data: 0x5c, row: 0xc } as const;

/** The character table's row of each character an MSB places. */
export function readCharacterRows(bytes: Uint8Array): number[] {
    const r = new Reader(bytes, 'MSB');
    return (sections(r).get(PARTS) ?? []).flatMap(at => (r.u32(at + PART.type) === PART_CHARACTER ? [r.u32(at + r.u32(at + CHARACTER_ROW.data) + CHARACTER_ROW.row)] : []));
}

/** Something to take: where the thing it lies on stands, and that thing's number. */
export interface MsbTreasure {
    readonly position: Vec3;
    readonly id: number;
}

/** The treasures an MSB places on objects. One on no part (the disc has some) is nowhere, and left out. */
export function readTreasures(bytes: Uint8Array): MsbTreasure[] {
    const r = new Reader(bytes, 'MSB');
    const all = sections(r);
    const [events, parts] = [all.get(EVENTS), all.get(PARTS)];
    if (!events || !parts) throw new Error('MSB: no events or no parts');
    return events.flatMap(at => {
        if (r.u32(at + EVENT.type) !== TREASURE.type) return [];
        const index = r.u32(at + r.u32(at + EVENT.data) + TREASURE.part);
        if (index === NONE) return [];
        const part = parts[index];
        if (part === undefined) throw new Error('MSB: a treasure on a part the block has not');
        if (r.u32(part + PART.type) !== PART_OBJECT) return [];
        return [{ position: r.vec3(part + PART.position), id: entityId(r, part) }];
    });
}

/** The regions of a block that have a number, by it: where each is. The disc gives some numbers to several. */
export function readRegions(bytes: Uint8Array): Map<number, Vec3[]> {
    const r = new Reader(bytes, 'MSB');
    const points = sections(r).get(POINTS);
    if (!points) throw new Error('MSB: no regions');
    const out = new Map<number, Vec3[]>();
    for (const at of points) {
        const id = r.u32(at + r.u32(at + POINT.data));
        if (id !== NONE) out.set(id, [...(out.get(id) ?? []), r.vec3(at + POINT.position)]);
    }
    return out;
}

const RADIANS = Math.PI / 180;

/** A mesh's corner where its part stands: scaled, turned about x, then z, then y, and moved. */
export function placed(part: MsbPart, v: Vec3): Vec3 {
    const [sx, sy, sz] = part.scale;
    const [rx, ry, rz] = part.rotation;
    const turn = (deg: number): [number, number] => [Math.cos(deg * RADIANS), Math.sin(deg * RADIANS)];
    const [[cx, sinX], [cy, sinY], [cz, sinZ]] = [turn(rx), turn(ry), turn(rz)];
    const [x0, y0, z0] = [v[0] * sx, v[1] * sy, v[2] * sz];
    const [y1, z1] = [y0 * cx - z0 * sinX, y0 * sinX + z0 * cx];
    const [x2, y2] = [x0 * cz - y1 * sinZ, x0 * sinZ + y1 * cz];
    const [px, py, pz] = part.position;
    return [x2 * cy + z1 * sinY + px, y2 + py, -x2 * sinY + z1 * cy + pz];
}

/** A block's walkable floor: every navmesh its MSB places, each a piece. */
export function readFloor(msb: Uint8Array, nvmbnd: Uint8Array): Triangle[] {
    const meshes = readBnd(nvmbnd);
    const parts = readMsb(msb).filter(p => p.type === PART_NAVMESH);
    if (parts.length === 0) throw new Error('MSB: no walkable floor placed');
    return parts.flatMap((part, piece) => {
        const mesh = meshes.get(part.model);
        if (!mesh) throw new Error(`the block places ${part.model}, which its archive hasn't`);
        return readNvm(mesh).map(([a, b, c]) => ({ at: [placed(part, a), placed(part, b), placed(part, c)] as const, piece }));
    });
}
