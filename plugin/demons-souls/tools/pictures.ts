import type { AssetOutput, InputFile } from '@mabelguide/sdk';
import type { DemonPicture } from '../ref-pictures.js';
import { listBnd } from './files.js';
import { readModel } from './flver.js';
import { moveSurface, posed, type Turn } from './pose.js';
import { renderStill, type Figure } from './still.js';
import { decode, readTextures, type Picture } from './textures.js';

/*
 * Ref's pictures of the demons, drawn from the player's own disc in the core's sandbox. Nothing here is committed: the
 * models and their textures are the disc's (data-licensing.md).
 */

const part = (archive: ReturnType<typeof listBnd>, ending: string): Uint8Array => {
    const file = archive.find(f => f.name.endsWith(ending));
    if (!file) throw new Error(`character archive: no ${ending} in it`);
    return file.bytes;
};

/** A character's model as figures to draw, stood as `turns` say. A surface whose picture its archive lacks is left out. */
export function figuresOf(chrbnd: Uint8Array, turns: readonly Turn[] = []): Figure[] {
    const archive = listBnd(chrbnd);
    const model = readModel(part(archive, '.flver'));
    const textures = readTextures(part(archive, '.tpf'));
    const decoded = new Map<string, Picture>();
    const pictureOf = (name: string): Picture | undefined => {
        const [known, texture] = [decoded.get(name), textures.get(name)];
        if (known || !texture) return known;
        const picture = decode(texture);
        decoded.set(name, picture);
        return picture;
    };
    const moved = turns.length ? posed(model.bones, turns) : undefined;
    return model.surfaces.flatMap(s => {
        const picture = s.texture === undefined ? undefined : pictureOf(s.texture);
        if (!picture) return [];
        const { positions, normals, uvs, triangles } = moved ? moveSurface(s, moved) : s;
        return [{ positions, normals, uvs, triangles, picture }];
    });
}

const RADIANS = Math.PI / 180;

/* a figure stood elsewhere on the ground, turned about the vertical */
function stood(f: Figure, { x, z, turn }: { x: number; z: number; turn: number }): Figure {
    const [c, s] = [Math.cos(turn * RADIANS), Math.sin(turn * RADIANS)];
    const about = (v: Float32Array, dx: number, dz: number): Float32Array => {
        const out = new Float32Array(v.length);
        for (let i = 0; i < v.length; i += 3) {
            out[i] = (v[i] ?? 0) * c + (v[i + 2] ?? 0) * s + dx;
            out[i + 1] = v[i + 1] ?? 0;
            out[i + 2] = (v[i + 2] ?? 0) * c - (v[i] ?? 0) * s + dz;
        }
        return out;
    };
    return { ...f, positions: about(f.positions, x, z), normals: about(f.normals, 0, 0) };
}

/** A model's archive among the disc's files, as the manifest hands it. */
export const modelFile = (model: string): string => `${model}/${model}.chrbnd`;

/** A demon's still. */
export function demonStill({ model, view, pose, crowd }: DemonPicture, read: (model: string) => Uint8Array): Picture {
    const one = crowd ? figuresOf(read(crowd.model)) : [];
    return renderStill([...figuresOf(read(model), pose), ...(crowd?.stand ?? []).flatMap(at => one.map(f => stood(f, at)))], view);
}

/** A loading screen's archive, as the manifest hands it. */
export const screenFile = (screen: string): string => `${screen}.tpf`;

/** A dot's face, square: as large as the other packs' tokens. */
export const FACE_SIDE = 128;

export const imageOutput = (id: string, purpose: 'icon' | 'actor', { width, height, pixels }: Picture): AssetOutput => ({
    kind: 'image',
    purpose,
    id,
    encoding: { format: 'webp', lossless: true },
    width,
    height,
    pixels,
});

/** The whole of a file. */
export const wholeOf = (f: InputFile): Uint8Array => f.read(0, f.size);
