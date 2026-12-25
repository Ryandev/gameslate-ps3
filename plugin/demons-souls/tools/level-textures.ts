import type { InputFile } from '@gameslate/sdk';
import { Reader } from './files.js';
import { decode, type Picture } from './textures.js';

/*
 * A world's textures (`m02/m02_0000.tpf` and the rest), each read at the size it's drawn at: an archive keeps a texture
 * halved again and again after the whole one (worked out from the disc's own files; the archive's layout is textures.ts's, no code), so a picture that shows it small reads a few hundred bytes of it, not megabytes.
 */
const TPF = { count: 8, entries: 0x10, stride: 0x20, data: 0, size: 4, format: 8, width: 0xc, height: 0xe, name: 0x18 } as const;
/* DXT1, DXT1 with clear pixels, DXT5 (textures.ts); a block of the last is twice the others' */
const FORMATS: ReadonlyMap<number, number> = new Map([[0, 8], [1, 8], [5, 16]]);

interface Kept {
    readonly file: InputFile;
    readonly from: number;
    readonly width: number;
    readonly height: number;
    readonly sizes: number;
    readonly blockBytes: number;
}

const halved = (side: number, times: number): number => Math.max(1, side >> times);
const bytesAt = ({ width, height, blockBytes }: Pick<Kept, 'width' | 'height' | 'blockBytes'>, times: number): number =>
    Math.ceil(halved(width, times) / 4) * Math.ceil(halved(height, times) / 4) * blockBytes;

export class LevelTextures {
    private readonly kept = new Map<string, Kept>();
    private readonly pictures = new Map<string, Picture>();

    constructor(archives: readonly InputFile[]) {
        for (const file of archives) this.list(file);
    }

    private list(file: InputFile): void {
        const count = new Reader(file.read(0, TPF.entries), 'texture archive').u32(TPF.count);
        const entries = new Reader(file.read(0, TPF.entries + count * TPF.stride), 'texture archive');
        let names = file.size;
        for (let i = 0; i < count; i++) names = Math.min(names, entries.u32(TPF.entries + i * TPF.stride + TPF.data));
        /* the names lie before the first texture */
        const head = new Reader(file.read(0, names), 'texture archive');
        for (let i = 0; i < count; i++) {
            const at = TPF.entries + i * TPF.stride;
            const blockBytes = FORMATS.get(entries.u8(at + TPF.format));
            if (blockBytes === undefined) continue;
            const size = entries.u32(at + TPF.size);
            const one = { file, from: entries.u32(at + TPF.data), width: entries.u16(at + TPF.width), height: entries.u16(at + TPF.height), blockBytes };
            const most = 1 + Math.floor(Math.log2(Math.max(one.width, one.height)));
            let [sizes, total] = [0, 0];
            while (total < size && sizes < most) total += bytesAt(one, sizes++);
            /* one that isn't a plain run of halves (a cube of six) has only its first, whole size read */
            this.kept.set(head.name(entries.u32(at + TPF.name)), { ...one, sizes: total === size ? sizes : 1 });
        }
    }

    /** a texture's own size, undefined for one no archive given has */
    sizeOf(name: string): { readonly width: number; readonly height: number } | undefined {
        return this.kept.get(name);
    }

    /** A texture halved `times` times, or as often as the disc has it. */
    picture(name: string, times: number): Picture {
        const t = this.kept.get(name);
        if (!t) throw new Error(`no texture ${name}`);
        const half = Math.min(t.sizes - 1, times);
        const key = `${name}@${half}`;
        const known = this.pictures.get(key);
        if (known) return known;
        let from = t.from;
        for (let i = 0; i < half; i++) from += bytesAt(t, i);
        const [width, height] = [halved(t.width, half), halved(t.height, half)];
        const picture = decode({ name, width, height, alphaBlocks: t.blockBytes === 16, data: t.file.read(from, bytesAt(t, half)) });
        this.pictures.set(key, picture);
        return picture;
    }
}
