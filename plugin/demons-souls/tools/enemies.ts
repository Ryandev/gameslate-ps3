import type { ActorFacts, ActorNotesFile } from '@mabelguide/sdk';
import { DES_KINDS, filtersOf, kindSlug, seenWhen, whereMet, type DesKind } from '../enemies.js';
import { enemyPictureId } from '../ref-pictures.js';
import { Reader } from './files.js';

/*
 * Ref's list of enemies, from two of the disc's tables of numbers (`param/gameparam`): the characters' (`npcparam`) and the
 * effects' (`speffectparam`), whose rows the first names. Layout facts from the disc's own `paramdef` files.
 * Built on the player's PC and never committed.
 */

const PARAM = { nameAt: 0xc, count: 0xa, rows: 0x30, stride: 12 } as const;

/** A table's rows, by their number: where each one's words start. */
function readParam(bytes: Uint8Array, name: string): { r: Reader; at: ReadonlyMap<number, number> } {
    const r = new Reader(bytes, name);
    if (r.name(PARAM.nameAt) !== name) throw new Error(`not the table ${name}`);
    return {
        r,
        at: new Map(Array.from({ length: r.u16(PARAM.count) }, (_, i): [number, number] => [r.u32(PARAM.rows + i * PARAM.stride), r.u32(PARAM.rows + i * PARAM.stride + 4)])),
    };
}

/** Where a character's row keeps what the list says. */
export const NPC = { hp: 0x2c, souls: 0x3c, poison: 0x6a, plague: 0x6c, bleeding: 0x6e, level: 0x80 } as const;
const NO_LEVEL = 0;
/** Where an effect's row keeps what it makes of the full health. */
export const EFFECT_HP_RATE = 0x20;
/** A resistance no blow can wear through. */
export const IMMUNE = 999;

export interface KindNumbers {
    /** full health in a first game, the world's tendency neutral: the row's, by its level's rate, as the game cuts it off */
    readonly hp: number;
    readonly souls: number;
    readonly immuneTo: readonly string[];
}

/** What each row of the character table says. */
export function readKindNumbers(npcparam: Uint8Array, speffectparam: Uint8Array): (row: number) => KindNumbers {
    const npc = readParam(npcparam, 'npc_param_st');
    const effects = readParam(speffectparam, 'sp_effect_param_st');
    return row => {
        const at = npc.at.get(row);
        if (at === undefined) throw new Error(`the character table has no row ${row}`);
        const level = npc.r.u32(at + NPC.level);
        const effect = effects.at.get(level);
        if (level !== NO_LEVEL && effect === undefined) throw new Error(`the effect table has no row ${level}, the level of character ${row}`);
        /* the opening's have no level: their health is the row's own */
        const rate = level === NO_LEVEL || effect === undefined ? 1 : effects.r.f32(effect + EFFECT_HP_RATE);
        const never = (offset: number): boolean => npc.r.u16(at + offset) >= IMMUNE;
        return {
            /* in the console's 32-bit floats, which round a whole number up where 64 bits fall just short of it */
            hp: Math.trunc(Math.fround(npc.r.u32(at + NPC.hp) * rate)),
            souls: npc.r.u32(at + NPC.souls),
            immuneTo: [...(never(NPC.poison) ? ['Poison'] : []), ...(never(NPC.plague) ? ['Plague'] : []), ...(never(NPC.bleeding) ? ['Bleeding'] : [])],
        };
    };
}

/* "78", or "74 to 168" */
function range(values: readonly number[]): string {
    const inOrder = [...values].sort((a, b) => a - b);
    const [least, most] = [inOrder[0], inOrder[inOrder.length - 1]];
    return least === most ? `${least}` : `${least} to ${most}`;
}

function numbersOf(rows: readonly KindNumbers[]): Pick<ActorFacts, 'hp' | 'stats' | 'immuneTo'> {
    const [first] = rows;
    /* one whose fight is another's, with no row to its name */
    if (!first) return {};
    const oneHp = rows.every(r => r.hp === first.hp);
    const souls = rows.map(r => r.souls).filter(n => n > 0);
    const stats = [
        ...(oneHp ? [] : [{ label: 'HP', value: range(rows.map(r => r.hp)) }]),
        /* a demon's row holds none: its souls come by another way, not read here */
        ...(souls.length > 0 ? [{ label: 'Souls', value: range(souls) }] : []),
    ];
    /* only what does nothing to any of them */
    const immuneTo = first.immuneTo.filter(what => rows.every(r => r.immuneTo.includes(what)));
    return { ...(oneHp ? { hp: first.hp } : {}), ...(stats.length > 0 ? { stats } : {}), ...(immuneTo.length > 0 ? { immuneTo } : {}) };
}

/** The picture an entry draws: a demon's, the still its Ref page has. */
export const kindPictureId = (kind: DesKind): string | undefined => (kind.boss === undefined || kind.boss === 'vanguard' ? undefined : enemyPictureId(kind.boss));

/** The list, in `DES_KINDS`' order. */
export function enemyNotes(npcparam: Uint8Array, speffectparam: Uint8Array): ActorNotesFile {
    const numbers = readKindNumbers(npcparam, speffectparam);
    return {
        actors: Object.fromEntries(
            DES_KINDS.map((kind): [string, ActorFacts] => {
                const picture = kindPictureId(kind);
                return [
                    kindSlug(kind),
                    {
                        name: kind.name,
                        seenWhen: seenWhen(kind),
                        ...(picture ? { picture } : {}),
                        where: whereMet(kind),
                        filters: filtersOf(kind),
                        ...numbersOf(kind.rows.map(numbers)),
                        ...(kind.tip ? { tip: kind.tip } : {}),
                    },
                ];
            }),
        ),
    };
}
