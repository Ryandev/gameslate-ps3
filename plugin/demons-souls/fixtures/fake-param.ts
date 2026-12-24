import { EFFECT_HP_RATE, NPC } from '../tools/enemies.js';
import { ascii, Writer } from './fake-disc.js';

/* Hand-made tables of numbers in the layout tools/enemies.ts reads: a head, the rows' numbers and where each lies. */

const ROW_BYTES = 0x100;

function fakeParam(name: string, rows: ReadonlyArray<readonly [number, (w: Writer, at: number) => void]>): Uint8Array {
    const w = new Writer();
    w.put(0xa, [rows.length >> 8, rows.length & 255]);
    w.put(0xc, [...ascii(name), 0]);
    const first = 0x30 + rows.length * 12;
    rows.forEach(([id, fill], i) => {
        const at = first + i * ROW_BYTES;
        w.word(0x30 + i * 12, id);
        w.word(0x34 + i * 12, at);
        w.put(at, Array.from({ length: ROW_BYTES }, () => 0));
        fill(w, at);
    });
    return w.done();
}

export interface FakeNpc {
    readonly hp?: number;
    readonly souls?: number;
    readonly poison?: number;
    readonly plague?: number;
    readonly bleeding?: number;
    /** the effect that sets its level */
    readonly level?: number;
}

export const fakeNpcs = (rows: ReadonlyArray<readonly [number, FakeNpc]>): Uint8Array =>
    fakeParam(
        'NPC_PARAM_ST',
        rows.map(([id, n]) => [
            id,
            (w, at) => {
                w.word(at + NPC.hp, n.hp ?? 100);
                w.word(at + NPC.souls, n.souls ?? 10);
                for (const what of ['poison', 'plague', 'bleeding'] as const) w.put(at + NPC[what], [(n[what] ?? 100) >> 8, (n[what] ?? 100) & 255]);
                w.word(at + NPC.level, n.level ?? 0);
            },
        ]),
    );

export const fakeEffects = (rows: ReadonlyArray<readonly [number, number]>): Uint8Array =>
    fakeParam('SP_EFFECT_PARAM_ST', rows.map(([id, rate]) => [id, (w, at) => w.word(at + EFFECT_HP_RATE, rate, true)]));
