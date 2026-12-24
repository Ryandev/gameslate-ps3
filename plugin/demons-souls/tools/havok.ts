/*
 * The disc's collision meshes (`<block>.hkxfilebnd`, an archive of them), read by a reader of our own: Havok 5.5
 * packfiles, big-endian, 4 bytes a pointer. A pointer is 0 in the file, and a list of fix-ups says what it points at;
 * another list says which class each object is.
 * Worked out from the player's disc: the files name their classes, and every mesh there was read (data-licensing.md).
 */

const HEADER = { magic: 0x57e0e057, magic2: 0x10c0c010, version: 0xc, rules: 0x10, sections: 0x14 } as const;
const VERSION = 5;
/** 4-byte pointers, big-endian, and two layout switches */
const LAYOUT = 0x04000101;
export const HAVOK_HEADER_BYTES = 0x40;
const SECTION = { bytes: 0x30, start: 0x14, local: 0x18, global: 0x1c, virtual: 0x20, exports: 0x24 } as const;
/* the sections are the class names, the types (empty) and the data, in this order */
const SECTIONS = 3;
const [NAMES, DATA] = [0, 2];
/* what one collision of the disc is instead of a mesh: a floor with no thickness, away from any edge */
const BOX = 'hkpBoxShape';
const SUBPART = 'hkpStorageExtendedMeshShapeMeshSubpartStorage';
/* a subpart's corners (4 floats each, the last unused) and its triangles (4 u16 each, the last unused): each a pointer, then a count */
const STORAGE = { corners: 8, triangles: 0x14, wide: 0x20 } as const;
const [CORNER_BYTES, INDEX_BYTES] = [16, 2];

const word = (bytes: Uint8Array, at: number): number => (((bytes[at] ?? 0) << 24) | ((bytes[at + 1] ?? 0) << 16) | ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0)) >>> 0;

/** Whether a file starts as one of these does, from its first bytes. */
export const isHavokMesh = (head: Uint8Array): boolean =>
    head.length >= HAVOK_HEADER_BYTES &&
    word(head, 0) === HEADER.magic &&
    word(head, 4) === HEADER.magic2 &&
    word(head, HEADER.version) === VERSION &&
    word(head, HEADER.rules) === LAYOUT &&
    word(head, HEADER.sections) === SECTIONS;

/** A mesh of a file: three numbers a corner, and four corners' places a triangle, the last unused. */
export interface HavokMesh {
    readonly corners: Float64Array;
    readonly triangles: Uint16Array;
}
export const TRIANGLE_INDICES = 4;

/** A collision file's meshes, in the file's own space; none for a box. A file with neither is refused: walls left out would read as drops. */
export function readHavokMeshes(bytes: Uint8Array): HavokMesh[] {
    if (!isHavokMesh(bytes)) throw new Error('not a Havok 5.5 mesh');
    /* past the end a DataView throws by itself */
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u32 = (at: number): number => view.getUint32(at);
    const section = (i: number) => {
        const at = HAVOK_HEADER_BYTES + i * SECTION.bytes;
        const start = u32(at + SECTION.start);
        return { start, part: (from: number): number => start + u32(at + from) };
    };
    const [names, data] = [section(NAMES), section(DATA)];
    const isNamed = (at: number, name: string): boolean => {
        for (let i = 0; i < name.length; i++) if (view.getUint8(at + i) !== name.charCodeAt(i)) return false;
        return view.getUint8(at + name.length) === 0;
    };
    const targets = new Map<number, number>();
    for (let at = data.part(SECTION.local); at + 8 <= data.part(SECTION.global); at += 8) targets.set(u32(at), u32(at + 4));
    /* where a list starts, undefined for an empty one, and how many it has */
    const list = (object: number, field: number) => ({ at: targets.get(object + field), count: u32(data.start + object + field + 4) });
    const meshes: HavokMesh[] = [];
    let isBox = false;
    for (let at = data.part(SECTION.virtual); at + 12 <= data.part(SECTION.exports); at += 12) {
        const object = u32(at);
        /* the lists are filled up with -1 */
        if (object === 0xffffffff) continue;
        const name = names.start + u32(at + 8);
        isBox ||= isNamed(name, BOX);
        if (!isNamed(name, SUBPART)) continue;
        if (list(object, STORAGE.wide).count > 0) throw new Error('Havok mesh: 32-bit triangles');
        const [from, index] = [list(object, STORAGE.corners), list(object, STORAGE.triangles)];
        if (index.count === 0) continue;
        if (from.at === undefined || index.at === undefined) throw new Error('Havok mesh: a list of nothing');
        /* a count past the file's end is refused before room is made for it */
        if (data.start + from.at + from.count * CORNER_BYTES > bytes.length || data.start + index.at + index.count * INDEX_BYTES > bytes.length) throw new Error('Havok mesh: a list past its end');
        const corners = new Float64Array(from.count * 3);
        for (let i = 0; i < from.count; i++) for (let k = 0; k < 3; k++) corners[i * 3 + k] = view.getFloat32(data.start + from.at + i * CORNER_BYTES + k * 4);
        if (!corners.every(Number.isFinite)) throw new Error('Havok mesh: a corner is no number');
        const triangles = new Uint16Array(index.count - (index.count % TRIANGLE_INDICES));
        for (let i = 0; i < triangles.length; i++) {
            const corner = view.getUint16(data.start + index.at + i * INDEX_BYTES);
            if (corner >= from.count && i % TRIANGLE_INDICES < 3) throw new Error(`Havok mesh: corner ${corner} of ${from.count}`);
            triangles[i] = corner;
        }
        meshes.push({ corners, triangles });
    }
    if (meshes.length === 0 && !isBox) throw new Error('Havok file: no mesh in it');
    return meshes;
}
