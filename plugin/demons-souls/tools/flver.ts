import { Reader, type Vec3 } from './files.js';

/*
 * A character's model on the disc (FLVER, big-endian, versions 0x14 and 0x15): its bones, its
 * surfaces and which picture each wears. Layout facts from SoulsFormats' and soulstruct's descriptions
 * of the format, checked against the player's disc; no code from either (data-licensing.md).
 */

export interface Bone {
    readonly name: string;
    /** the bone it hangs from, -1 for one that hangs from none */
    readonly parent: number;
    readonly translation: Vec3;
    /** radians, turned about x, then z, then y */
    readonly rotation: Vec3;
    readonly scale: Vec3;
}

export interface Surface {
    /** the picture it wears, by its name in the textures' archive; undefined for one that wears none */
    readonly texture: string | undefined;
    readonly positions: Float32Array;
    readonly normals: Float32Array;
    readonly uvs: Float32Array;
    /** four bones a corner, as the model numbers them, and how much each moves it */
    readonly bones: Uint16Array;
    readonly weights: Float32Array;
    /** three corners a triangle */
    readonly triangles: Uint32Array;
}

export interface Model {
    readonly bones: readonly Bone[];
    readonly surfaces: readonly Surface[];
}

export const HEAD = { data: 0xc, dummies: 0x14, materials: 0x18, bones: 0x1c, meshes: 0x20, end: 0x80 } as const;
export const DUMMY_BYTES = 0x40;
export const MATERIAL = { shader: 4, textures: 8, layout: 0xc, bytes: 0x20 } as const;
export const TEXTURES = { count: 0, first: 0x10, path: 0, use: 4, bytes: 0x10 } as const;
export const BONE = { translation: 0, name: 0xc, rotation: 0x10, parent: 0x1c, scale: 0x20, bytes: 0x80 } as const;
export const MESH = { material: 1, indices: 4, vertices: 8, bone: 0xc, palette: 0xe, indexAt: 0x4c, vertexBytes: 0x50, vertexAt: 0x54, bytes: 0x64 } as const;
export const PALETTE = 28;
export const LAYOUT = { count: 0, first: 0x10, bytes: 0x14, at: 4, type: 8, use: 0xc } as const;
const USE = { position: 0, weights: 1, bones: 2, normal: 3, uv: 5 } as const;
export const STRIP_END = 0xffff;
const NO_BONE = 0xffff;
const CORNERS = 4;
/* a texture coordinate is a whole number of these to the picture's side */
export const UV_UNIT = 1024;
const WEIGHT_UNIT = 0x7fff;
const DIFFUSE = 'g_diffuse';

interface Member {
    readonly at: number;
    readonly type: number;
}

/* where each part of a corner lies in it: the first of each use */
function readLayout(r: Reader, at: number): Map<number, Member> {
    const members = new Map<number, Member>();
    for (let i = 0; i < r.u16(at + LAYOUT.count); i++) {
        const m = at + LAYOUT.first + i * LAYOUT.bytes;
        const use = r.u32(m + LAYOUT.use);
        if (!members.has(use)) members.set(use, { at: r.u32(m + LAYOUT.at), type: r.u32(m + LAYOUT.type) });
    }
    return members;
}

export const baseName = (path: string): string => path.slice(path.lastIndexOf('\\') + 1).replace(/\.[a-z0-9]+$/, '');

interface Material {
    readonly texture: string | undefined;
    readonly layout: Map<number, Member>;
}

function readMaterial(r: Reader, at: number): Material {
    const list = r.u32(at + MATERIAL.textures);
    let texture: string | undefined;
    for (let i = 0; i < r.u8(list + TEXTURES.count); i++) {
        const entry = list + TEXTURES.first + i * TEXTURES.bytes;
        if (r.wideName(r.u32(entry + TEXTURES.use)) === DIFFUSE) texture ??= baseName(r.wideName(r.u32(entry + TEXTURES.path)));
    }
    return { texture: texture === '' ? undefined : texture, layout: readLayout(r, r.u32(at + MATERIAL.layout)) };
}

export function readBone(r: Reader, at: number): Bone {
    const parent = r.u16(at + BONE.parent);
    return {
        name: r.wideName(r.u32(at + BONE.name)),
        parent: parent === NO_BONE ? -1 : parent,
        translation: r.vec3(at + BONE.translation),
        rotation: r.vec3(at + BONE.rotation),
        scale: r.vec3(at + BONE.scale),
    };
}

/* the triangles of strips, each other one of which turns the other way; whatever a surface's own flag says,
 * every one on the disc is made of strips (the versions before 0x15 leave the flag 0) */
function readTriangles(r: Reader, at: number, count: number): Uint32Array {
    const out: number[] = [];
    let start = 0;
    for (let i = 0; i < count; i++) {
        const c = r.u16(at + 2 * i);
        if (c === STRIP_END) {
            start = i + 1;
            continue;
        }
        if (i - start < 2) continue;
        const a = r.u16(at + 2 * (i - 2));
        const b = r.u16(at + 2 * (i - 1));
        if (a === b || b === c || a === c) continue;
        if ((i - start) % 2 === 0) out.push(a, b, c);
        else out.push(b, a, c);
    }
    return Uint32Array.from(out);
}

function readSurface(r: Reader, at: number, data: number, materials: readonly Material[]): Surface {
    const material = materials[r.u8(at + MESH.material)];
    if (!material) throw new Error('model: a surface of no material');
    const count = r.u32(at + MESH.vertices);
    const stride = count ? r.u32(at + MESH.vertexBytes) / count : 0;
    const from = data + r.u32(at + MESH.vertexAt);
    const member = (use: number) => material.layout.get(use);
    const [position, normal, uv, bones, weights] = [member(USE.position), member(USE.normal), member(USE.uv), member(USE.bones), member(USE.weights)];
    if (!position) throw new Error('model: a surface whose corners stand nowhere');
    const palette = Array.from({ length: PALETTE }, (_, i) => r.u16(at + MESH.palette + 2 * i));
    const surface = {
        texture: material.texture,
        positions: new Float32Array(count * 3),
        normals: new Float32Array(count * 3),
        uvs: new Float32Array(count * 2),
        bones: new Uint16Array(count * CORNERS),
        weights: new Float32Array(count * CORNERS),
        triangles: readTriangles(r, data + r.u32(at + MESH.indexAt), r.u32(at + MESH.indices)),
    };
    for (let v = 0; v < count; v++) {
        const corner = from + v * stride;
        for (let k = 0; k < 3; k++) {
            surface.positions[v * 3 + k] = r.f32(corner + position.at + 4 * k);
            if (normal) surface.normals[v * 3 + k] = (r.u8(corner + normal.at + k) - 127) / 127;
        }
        if (uv) {
            surface.uvs[v * 2] = r.i16(corner + uv.at) / UV_UNIT;
            surface.uvs[v * 2 + 1] = r.i16(corner + uv.at + 2) / UV_UNIT;
        }
        for (let k = 0; k < CORNERS; k++) {
            surface.bones[v * CORNERS + k] = bones ? (palette[r.u8(corner + bones.at + k)] ?? NO_BONE) : r.u16(at + MESH.bone);
            surface.weights[v * CORNERS + k] = weights ? r.i16(corner + weights.at + 2 * k) / WEIGHT_UNIT : k === 0 ? 1 : 0;
        }
    }
    return surface;
}

/** A model's bones and surfaces, its corners as it is modelled. */
export function readModel(bytes: Uint8Array): Model {
    const r = new Reader(bytes, 'model');
    if (r.name(0) !== 'flver') throw new Error('not a FLVER model');
    const data = r.u32(HEAD.data);
    const materialsAt = HEAD.end + r.u32(HEAD.dummies) * DUMMY_BYTES;
    const bonesAt = materialsAt + r.u32(HEAD.materials) * MATERIAL.bytes;
    const meshesAt = bonesAt + r.u32(HEAD.bones) * BONE.bytes;
    const materials = Array.from({ length: r.u32(HEAD.materials) }, (_, i) => readMaterial(r, materialsAt + i * MATERIAL.bytes));
    return {
        bones: Array.from({ length: r.u32(HEAD.bones) }, (_, i) => readBone(r, bonesAt + i * BONE.bytes)),
        surfaces: Array.from({ length: r.u32(HEAD.meshes) }, (_, i) => readSurface(r, meshesAt + i * MESH.bytes, data, materials)),
    };
}
