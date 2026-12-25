import type { MsbPart, Vec3 } from './files.js';
import type { Bone, Surface } from './flver.js';

/*
 * A model stood another way than it is modelled (arms out like a cross): some of its bones turned about
 * their joints, and everything that hangs from them with them.
 */

export interface Turn {
    /** the bone's name, in small letters */
    readonly bone: string;
    /** degrees about the way the viewer looks (an arm down or up), about the vertical (across the body), and
     * about the line from side to side (to the front or the back), in that order */
    readonly roll?: number;
    readonly yaw?: number;
    readonly pitch?: number;
}

/* where a bone's own space lies in the model's: three rows of a turn and a shift */
export type Place = readonly number[];
export const NOWHERE: Place = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const RADIANS = Math.PI / 180;

const at = (m: Place, row: number, column: number): number => m[row * 4 + column] ?? 0;

/* `inner`, then `outer` */
export function chained(outer: Place, inner: Place): Place {
    const out: number[] = [];
    for (let row = 0; row < 3; row++)
        for (let column = 0; column < 4; column++) {
            let sum = column === 3 ? at(outer, row, 3) : 0;
            for (let k = 0; k < 3; k++) sum += at(outer, row, k) * at(inner, k, column);
            out.push(sum);
        }
    return out;
}

const aboutX = (a: number): Place => [1, 0, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, 0, Math.sin(a), Math.cos(a), 0];
const aboutY = (a: number): Place => [Math.cos(a), 0, Math.sin(a), 0, 0, 1, 0, 0, -Math.sin(a), 0, Math.cos(a), 0];
const aboutZ = (a: number): Place => [Math.cos(a), -Math.sin(a), 0, 0, Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1, 0];
const shifted = ([x, y, z]: Vec3): Place => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const sized = ([x, y, z]: Vec3): Place => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];

/* turned about x, then z, then y, in radians, as both a bone and a part of a block are */
const placeOfOwn = (translation: Vec3, [x, y, z]: Vec3, scale: Vec3): Place =>
    chained(shifted(translation), chained(aboutY(y), chained(aboutZ(z), chained(aboutX(x), sized(scale)))));

/** Where a block puts one of its parts. */
export const partPlace = ({ position, rotation: [x, y, z], scale }: Pick<MsbPart, 'position' | 'rotation' | 'scale'>): Place =>
    placeOfOwn(position, [x * RADIANS, y * RADIANS, z * RADIANS], scale);

/** Where each bone lies in the model, as it is modelled. */
export function bonePlaces(bones: readonly Bone[]): Place[] {
    const places = new Map<number, Place>();
    const placeOf = (i: number): Place => {
        const [known, bone] = [places.get(i), bones[i]];
        if (known) return known;
        if (!bone) return NOWHERE;
        /* held first, so bones that hang from each other can't go round for ever */
        places.set(i, NOWHERE);
        const place = chained(placeOf(bone.parent), placeOfOwn(bone.translation, bone.rotation, bone.scale));
        places.set(i, place);
        return place;
    };
    return bones.map((_, i) => placeOf(i));
}

/** Where each bone's joint is as the model is modelled. */
export const joints = (bones: readonly Bone[]): Vec3[] => bonePlaces(bones).map(m => [at(m, 0, 3), at(m, 1, 3), at(m, 2, 3)]);

/* whether `bone` is `root` or hangs from it */
function hangsFrom(bones: readonly Bone[], bone: number, root: number): boolean {
    for (let i = bone, steps = 0; i >= 0 && steps <= bones.length; i = bones[i]?.parent ?? -1, steps++) if (i === root) return true;
    return false;
}

/** How far the turns move each bone from where it is modelled. Each turns about where the ones before it left its joint. */
export function posed(bones: readonly Bone[], turns: readonly Turn[]): Place[] {
    const home = joints(bones);
    const moved: Place[] = bones.map(() => NOWHERE);
    for (const { bone, roll = 0, yaw = 0, pitch = 0 } of turns) {
        const root = bones.findIndex(b => b.name === bone);
        const [joint, sofar] = [home[root], moved[root]];
        if (!joint || !sofar) throw new Error(`pose: no bone ${bone}`);
        const pin = chained(sofar, shifted(joint));
        const [x, y, z] = [at(pin, 0, 3), at(pin, 1, 3), at(pin, 2, 3)];
        const turn = chained(aboutX(pitch * RADIANS), chained(aboutY(yaw * RADIANS), aboutZ(roll * RADIANS)));
        const about = chained(shifted([x, y, z]), chained(turn, shifted([-x, -y, -z])));
        bones.forEach((_, i) => {
            const before = moved[i];
            if (before && hangsFrom(bones, i, root)) moved[i] = chained(about, before);
        });
    }
    return moved;
}

/** A surface with each corner where its bones moved it. */
export function moveSurface(s: Surface, moved: readonly Place[]): Surface {
    const positions = new Float32Array(s.positions.length);
    const normals = new Float32Array(s.normals.length);
    for (let v = 0; v * 3 < positions.length; v++) {
        const x = s.positions[v * 3] ?? 0;
        const y = s.positions[v * 3 + 1] ?? 0;
        const z = s.positions[v * 3 + 2] ?? 0;
        const nx = s.normals[v * 3] ?? 0;
        const ny = s.normals[v * 3 + 1] ?? 0;
        const nz = s.normals[v * 3 + 2] ?? 0;
        let whole = 0;
        for (let k = 0; k < 4; k++) {
            const weight = s.weights[v * 4 + k] ?? 0;
            if (weight === 0) continue;
            const m = moved[s.bones[v * 4 + k] ?? 0] ?? NOWHERE;
            whole += weight;
            for (let row = 0; row < 3; row++) {
                const a = m[row * 4] ?? 0;
                const b = m[row * 4 + 1] ?? 0;
                const c = m[row * 4 + 2] ?? 0;
                positions[v * 3 + row] = (positions[v * 3 + row] ?? 0) + weight * (a * x + b * y + c * z + (m[row * 4 + 3] ?? 0));
                normals[v * 3 + row] = (normals[v * 3 + row] ?? 0) + weight * (a * nx + b * ny + c * nz);
            }
        }
        /* a corner no bone moves stays; the weights of one that some do add up to about 1 */
        if (whole === 0) {
            positions.set([x, y, z], v * 3);
            normals.set([nx, ny, nz], v * 3);
            continue;
        }
        for (let row = 0; row < 3; row++) positions[v * 3 + row] = (positions[v * 3 + row] ?? 0) / whole;
    }
    return { ...s, positions, normals };
}
