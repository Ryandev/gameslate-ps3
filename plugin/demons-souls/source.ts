import type { Bytes, GameState } from '@gameslate/sdk';
import type { GameMemory, GamePlugin } from '@gameslate/sdk/plugin';
import {
    AREA_NONE,
    FLAGS_AREA,
    FLAGS_TOC,
    FLAGS_TOC_SLOT,
    GUEST_MIN,
    PGD,
    PGD_BYTES,
    PGD_ROOT,
    PGD_ROOT_OFFSET,
    STAT_COUNT,
    STAT_STRIDE,
} from './addresses.js';
import { DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { DES_MENUS, areaToPlace } from './places.js';

export const DES_GAME_ID = 'demons-souls';
/** The European disc, version 01.00, no update installed: TITLE_ID.APP_VER as the core reads them. */
export const DES_EU_BUILD = 'BLES00932.01.00';

/* the largest souls count the HUD's nine digits hold */
const SOULS_MAX = 999_999_999;
/* HP, MP and stamina: the largest the runs' screens showed, in the Apollo save edited to every
 * value's cap (ds6); the game's own ceiling isn't known */
const POOL_MAX = 99_999;
const STAT_MIN = 1;
const STAT_MAX = 99;
/* the soul level is the eight stats' sum less 80: every class starts its stats at 80 + its level
 * (runs ds3 and ds6: 86 → 6 and 792 → 712, as the Status screen shows) */
const SOUL_LEVEL_BASE = 80;

export const DES_STATS = [
    'vitality',
    'intelligence',
    'endurance',
    'strength',
    'dexterity',
    'magic',
    'faith',
    'luck',
] as const;

/** At the title (the area word AREA_NONE: no world loaded), or in a world: its area word and the
 * player's game data block, PGD_BYTES from its start. */
export type DesRaw =
    | { readonly kind: 'title' }
    | { readonly kind: 'play'; readonly area: number; readonly pgd: Bytes };

const hex = (n: number) => `0x${n.toString(16)}`;

/* What a read does when its page isn't mapped: on the first pass the core's map may be stale
 * (RPCS3 maps the heap as the game allocates it), so it's nothing yet; on the pass after a
 * refresh a set pointer leading to an unmapped page means the chain is wrong. */
type Miss = (what: string, at: number) => null;
const missSoft: Miss = () => null;
const missLoud: Miss = (what, at) => {
    throw new Error(`demons-souls: ${what} at ${hex(at)} is unmapped after refreshing the mappings`);
};

function wordAt(memory: GameMemory, at: number, what: string, miss: Miss): number | null {
    return memory.read(BigInt(at), 4)?.readUInt32BE(0) ?? miss(what, at);
}

/* a pointer a chain follows: null while not set yet (0, as it is while the game boots), else at
 * or above the executable (a u32 can't pass the guest's top), or the chain is wrong */
function pointerAt(memory: GameMemory, at: number, what: string, miss: Miss): number | null {
    const word = wordAt(memory, at, what, miss);
    if (word === null || word === 0) return null;
    if (word < GUEST_MIN)
        throw new Error(`demons-souls: ${what} at ${hex(at)} is ${hex(word)}, outside the guest`);
    return word;
}

/* the chains' roots sit in the executable's data, which reads as nothing until it's loaded */
function readArea(memory: GameMemory, miss: Miss): number | null {
    const toc = pointerAt(memory, FLAGS_TOC, 'the flag table pointer', missSoft);
    if (toc === null) return null;
    const slot = pointerAt(memory, toc + FLAGS_TOC_SLOT, 'the flag manager slot', miss);
    if (slot === null) return null;
    const flags = pointerAt(memory, slot, 'the flag manager', miss);
    if (flags === null) return null;
    return wordAt(memory, flags + FLAGS_AREA, 'the area word', miss);
}

function readPgd(memory: GameMemory, miss: Miss): Bytes | null {
    const root = pointerAt(memory, PGD_ROOT, 'the game data root', missSoft);
    if (root === null) return null;
    const pgd = pointerAt(memory, root + PGD_ROOT_OFFSET, 'the game data', miss);
    if (pgd === null) return null;
    return memory.read(BigInt(pgd), PGD_BYTES) ?? miss('the game data block', pgd);
}

/**
 * What the pack decodes, or null while the game boots (a chain's pointer still 0, or the
 * executable not loaded). A page missing under a set pointer asks the core for the mappings
 * again, and throws if it's still missing.
 */
export function readDesRaw(memory: GameMemory): DesRaw | null {
    const read = (miss: Miss): DesRaw | null => {
        const area = readArea(memory, miss);
        if (area === null) return null;
        /* the title needs no game data, which may not be set up yet */
        if (area === AREA_NONE) return { kind: 'title' };
        const pgd = readPgd(memory, miss);
        return pgd === null ? null : { kind: 'play', area, pgd };
    };
    const first = read(missSoft);
    if (first) return first;
    memory.refreshMappings();
    return read(missLoud);
}

/** A field read within the range the game holds it in, or a throw naming the field. */
function bounded(name: string, value: number, min: number, max: number): number {
    if (value < min || value > max)
        throw new Error(`demons-souls: ${name} ${value} is outside ${min}..${max}`);
    return value;
}

/* a pool (HP, MP, stamina): now, and the maximum in effect */
function pool(p: Bytes, name: string, at: number, atMax: number, floor: 'zero' | 'debt' = 'zero'): [number, number] {
    const max = bounded(`${name} maximum`, p.readInt32BE(atMax), 1, POOL_MAX);
    /* stamina goes into debt: an action started on a little stamina takes it below 0 (ds22 held -14
     * of 95, the HUD's bar empty). The debt is bounded by the whole bar, a sanity bound: no run
     * found the dearest action's cost. */
    return [bounded(name, p.readInt32BE(at), floor === 'debt' ? -max : 0, max), max];
}

function statCounters(p: Bytes): Record<string, number> {
    const out: Record<string, number> = {};
    let sum = 0;
    DES_STATS.forEach((stat, i) => {
        const value = bounded(stat, p.readInt32BE(PGD.stats + i * STAT_STRIDE), STAT_MIN, STAT_MAX);
        out[stat] = value;
        sum += value;
    });
    out['soulLevel'] = bounded('soul level', sum - SOUL_LEVEL_BASE, 1, STAT_COUNT * STAT_MAX - SOUL_LEVEL_BASE);
    return out;
}

function counters(p: Bytes, tracked: ReadonlySet<DesEvidenceGroup>): Record<string, number> {
    const out: Record<string, number> = {};
    if (tracked.has('souls')) out['souls'] = bounded('souls', p.readInt32BE(PGD.souls), 0, SOULS_MAX);
    if (tracked.has('hp')) [out['hp'], out['hpMax']] = pool(p, 'HP', PGD.hp, PGD.hpMax);
    if (tracked.has('mp')) [out['mp'], out['mpMax']] = pool(p, 'MP', PGD.mp, PGD.mpMax);
    if (tracked.has('stamina'))
        [out['stamina'], out['staminaMax']] = pool(p, 'stamina', PGD.stamina, PGD.staminaMax, 'debt');
    if (tracked.has('stats')) Object.assign(out, statCounters(p));
    return out;
}

/** The state for one read: the groups `tracked` leaves out aren't in it (unknown, not 0). */
export function desState(
    raw: DesRaw,
    asOf: number,
    tracked: ReadonlySet<DesEvidenceGroup> = DES_TRACKED,
): GameState {
    const provenance = { source: 'ram' as const, asOf };
    if (raw.kind === 'title')
        return { phase: 'title', provenance, locationId: DES_MENUS.id, position: null, objectives: {}, flags: {} };
    const c = counters(raw.pgd, tracked);
    return {
        /* loading screens and cutscenes read as play: no run found what tells them apart (README) */
        phase: 'in_stage',
        provenance,
        locationId: areaToPlace(raw.area).id,
        position: null,
        ...(Object.keys(c).length > 0 ? { counters: c } : {}),
        objectives: {},
        flags: {},
    };
}

export const desSource: GamePlugin = {
    gameId: DES_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'stats'],
    supportedBuildIds: new Map([[DES_EU_BUILD, { region: "Demon's Souls (Europe, BLES00932, 01.00)" }]]),
    executableHints: [],
    createSession: memory => ({
        poll: () => {
            const raw = readDesRaw(memory);
            return raw ? desState(raw, Date.now()) : null;
        },
        close: () => undefined,
    }),
};
