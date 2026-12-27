import { Reader, type MsbPart } from './files.js';
import { baseName, BONE, DUMMY_BYTES, HEAD, LAYOUT, MATERIAL, MESH, PALETTE, readBone, TEXTURES } from './flver.js';
import { bonePlaces, chained, NOWHERE, partPlace, type Place } from './pose.js';

/*
 * A piece of a level (`m02_00_00_00/m2036b0.flver`): the file a character's model is (flver.ts), with what a character's
 * hasn't: a second picture mixed in by a corner's colour, and the light the game baked for it. Its surfaces are only
 * described here, where in the file each part of a corner lies, and read as they are drawn (tools/painted.ts): a block has a
 * million corners, and most are never on the page. Layout facts as flver.ts's, checked against the player's disc; no code. A piece lies where its bones and its block put it: most bones move
 * nothing, but some pieces are kept far from where they stand.
 */
const USE = { position: 0, bones: 2, normal: 3, uv: 5, colour: 10 } as const;
/* a pair of texture coordinates together: the picture's, then the second picture's or the light's */
const TWO_PAIRS = 0x16;
const PAIR = 4;
/* what is drawn see-through, by its shader's name: glass, water, blood on a floor */
const SEE_THROUGH = /_alp\.mtd$|_water/;
/* light that only brightens what is behind it, drawn as a sheet in the air, and the sky */
const UNSEEN = /_add\.mtd$|_sky/;

export interface PieceSurface {
    readonly count: number;
    readonly stride: number;
    /** where the first corner and the first strip's first corner are in the file */
    readonly corners: number;
    readonly strips: number;
    readonly indices: number;
    /** where each lies in a corner; a second picture and a light only with their place */
    readonly position: number;
    readonly normal: number;
    readonly bone: number | undefined;
    readonly mix: number | undefined;
    readonly first: Worn;
    readonly second: Worn | undefined;
    readonly light: Worn | undefined;
    readonly seeThrough: boolean;
    /** where each of the surface's bones puts a corner; empty where none moves any */
    readonly places: readonly Place[];
}
/** A picture a surface wears, and where in a corner its place on it lies. */
export interface Worn {
    readonly name: string;
    readonly uv: number;
}

const still = (m: Place): boolean => m.every((v, i) => Math.abs(v - (NOWHERE[i] ?? 0)) < 1e-5);

function picturesOf(r: Reader, material: number): Map<string, string> {
    const list = r.u32(material + MATERIAL.textures);
    const worn = new Map<string, string>();
    for (let i = 0; i < r.u8(list + TEXTURES.count); i++) {
        const entry = list + TEXTURES.first + i * TEXTURES.bytes;
        const name = baseName(r.wideName(r.u32(entry + TEXTURES.path)));
        if (name !== '') worn.set(r.wideName(r.u32(entry + TEXTURES.use)), name);
    }
    return worn;
}

/* where a use's `index`th member lies in a corner */
function memberOf(r: Reader, layout: number, use: number, index = 0): { at: number; type: number } | undefined {
    for (let i = 0; i < r.u16(layout + LAYOUT.count); i++) {
        const m = layout + LAYOUT.first + i * LAYOUT.bytes;
        if (r.u32(m + LAYOUT.use) === use && r.u32(m + LAYOUT.use + 4) === index) return { at: r.u32(m + LAYOUT.at), type: r.u32(m + LAYOUT.type) };
    }
    return undefined;
}

function surfaceAt(r: Reader, at: number, material: number, bones: readonly Place[], placed: Place): PieceSurface | undefined {
    const data = r.u32(HEAD.data);
    const [count, indices, layout] = [r.u32(at + MESH.vertices), r.u32(at + MESH.indices), r.u32(material + MATERIAL.layout)];
    const [position, normal, uv, more] = [memberOf(r, layout, USE.position), memberOf(r, layout, USE.normal), memberOf(r, layout, USE.uv), memberOf(r, layout, USE.uv, 1)];
    const worn = picturesOf(r, material);
    const [first, second, light] = [worn.get('g_diffuse'), worn.get('g_diffuse_2'), worn.get('g_lightmap')];
    const shader = r.wideName(r.u32(material + MATERIAL.shader));
    /* water wears no picture of its own: what lies under it is drawn */
    if (count === 0 || indices === 0 || !position || !normal || !uv || first === undefined || UNSEEN.test(shader)) return undefined;
    const pairs = uv.type === TWO_PAIRS;
    const lightAt = more ? more.at : pairs && second === undefined ? uv.at + PAIR : undefined;
    const bone = memberOf(r, layout, USE.bones)?.at;
    /* corners that name no bone all hang from the surface's one; a bone the piece hasn't moves nothing */
    const its = bone === undefined ? [r.u16(at + MESH.bone)] : Array.from({ length: PALETTE }, (_, i) => r.u16(at + MESH.palette + 2 * i));
    const places = its.map(b => bones[b] ?? placed);
    return {
        count,
        stride: r.u32(at + MESH.vertexBytes) / count,
        corners: data + r.u32(at + MESH.vertexAt),
        strips: data + r.u32(at + MESH.indexAt),
        indices,
        position: position.at,
        normal: normal.at,
        bone,
        mix: memberOf(r, layout, USE.colour)?.at,
        first: { name: first, uv: uv.at },
        second: second !== undefined && pairs ? { name: second, uv: uv.at + PAIR } : undefined,
        light: light !== undefined && lightAt !== undefined ? { name: light, uv: lightAt } : undefined,
        seeThrough: SEE_THROUGH.test(shader),
        places: places.every(still) ? [] : places,
    };
}

/** A piece's surfaces where the block puts it. */
export function readPiece(bytes: Uint8Array, part: Pick<MsbPart, 'position' | 'rotation' | 'scale'>): PieceSurface[] {
    const r = new Reader(bytes, 'level piece');
    if (r.name(0) !== 'flver') throw new Error('level piece: not a FLVER model');
    const materialsAt = HEAD.end + r.u32(HEAD.dummies) * DUMMY_BYTES;
    const bonesAt = materialsAt + r.u32(HEAD.materials) * MATERIAL.bytes;
    const meshesAt = bonesAt + r.u32(HEAD.bones) * BONE.bytes;
    const placed = partPlace(part);
    const bones = bonePlaces(Array.from({ length: r.u32(HEAD.bones) }, (_, i) => readBone(r, bonesAt + i * BONE.bytes))).map(m => chained(placed, m));
    return Array.from({ length: r.u32(HEAD.meshes) }, (_, i) => {
        const at = meshesAt + i * MESH.bytes;
        return surfaceAt(r, at, materialsAt + r.u8(at + MESH.material) * MATERIAL.bytes, bones, placed);
    })
        .filter(s => s !== undefined);
}
