import type { Bytes, GameState } from '@gameslate/sdk';
import type { GameMemory, GamePlugin } from '@gameslate/sdk/plugin';
import {
    AREA_NONE,
    FLAGS_AREA,
    FLAGS_TOC,
    FLAGS_TOC_SLOT,
    GUEST_END,
    GUEST_MIN,
    PGD,
    PGD_BYTES,
    PGD_ROOT,
    PGD_ROOT_OFFSET,
    STAT_COUNT,
    STAT_STRIDE,
} from './addresses.js';
import { DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { DES_MENUS, getPlace } from './places.js';

export const DES_GAME_ID = 'demons-souls';
/** The European disc, version 01.00, no update installed: TITLE_ID.APP_VER as the core reads them. */
export const DES_EU_BUILD = 'BLES00932.01.00';

/* the largest souls count the HUD's nine digits hold */
const SOULS_MAX = 999_999_999;
/* HP, MP and stamina: the largest the runs' screens showed (a save at every stat's cap) */
const POOL_MAX = 99_999;
const STAT_MIN = 1;
const STAT_MAX = 99;
/* the soul level is the eight stats' sum less 80: every class starts its stats at 80 + its level
 * (runs ds1 and ds2: 792 → 712 and 86 → 6, as the profile list and Status screen show) */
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

export interface DesRaw {
    /** the area word: AREA_NONE outside a world */
    readonly area: number;
    /** the player's game data block, PGD_BYTES from its start */
    readonly pgd: Bytes;
}

const hex = (n: number) => `0x${n.toString(16)}`;

/* a pointer a chain follows: null while it's unmapped or not set yet (0, as it is while the game
 * boots), else inside the guest, or the chain is wrong */
function pointerAt(memory: GameMemory, at: number, what: string): number | null {
    const word = memory.read(BigInt(at), 4)?.readUInt32BE(0);
    if (word === undefined || word === 0) return null;
    if (word < GUEST_MIN || word >= GUEST_END)
        throw new Error(`demons-souls: ${what} at ${hex(at)} is ${hex(word)}, outside the guest`);
    return word;
}

function readArea(memory: GameMemory): number | null {
    const toc = pointerAt(memory, FLAGS_TOC, 'the flag table pointer');
    if (toc === null) return null;
    const slot = pointerAt(memory, toc + FLAGS_TOC_SLOT, 'the flag manager slot');
    if (slot === null) return null;
    const flags = pointerAt(memory, slot, 'the flag manager');
    if (flags === null) return null;
    return memory.read(BigInt(flags + FLAGS_AREA), 4)?.readUInt32BE(0) ?? null;
}

function readPgd(memory: GameMemory): Bytes | null {
    const root = pointerAt(memory, PGD_ROOT, 'the game data root');
    if (root === null) return null;
    const pgd = pointerAt(memory, root + PGD_ROOT_OFFSET, 'the game data');
    if (pgd === null) return null;
    return memory.read(BigInt(pgd), PGD_BYTES);
}

/**
 * What the pack decodes, or null while a page it reads isn't mapped yet. RPCS3 maps the game's
 * heap as the game allocates it, so a miss asks the core for the mappings again first.
 */
export function readDesRaw(memory: GameMemory): DesRaw | null {
    const read = () => {
        const area = readArea(memory);
        const pgd = readPgd(memory);
        return area === null || pgd === null ? null : { area, pgd };
    };
    const first = read();
    if (first) return first;
    memory.refreshMappings();
    return read();
}

/** A field read within the range the game holds it in, or a throw naming the field. */
function bounded(name: string, value: number, min: number, max: number): number {
    if (value < min || value > max)
        throw new Error(`demons-souls: ${name} ${value} is outside ${min}..${max}`);
    return value;
}

/* a pool (HP, MP, stamina): now, and the maximum in effect */
function pool(p: Bytes, name: string, at: number, atMax: number): [number, number] {
    const max = bounded(`${name} maximum`, p.readInt32BE(atMax), 1, POOL_MAX);
    return [bounded(name, p.readInt32BE(at), 0, max), max];
}

function statCounters(p: Bytes): Record<string, number> {
    const out: Record<string, number> = {};
    let sum = 0;
    DES_STATS.forEach((stat, i) => {
        const value = bounded(stat, p.readInt32BE(PGD.stats + i * STAT_STRIDE), STAT_MIN, STAT_MAX);
        out[stat] = value;
        sum += value;
    });
    if (DES_STATS.length !== STAT_COUNT) throw new Error('demons-souls: the stat list is not eight');
    out['soulLevel'] = bounded('soul level', sum - SOUL_LEVEL_BASE, 1, STAT_COUNT * STAT_MAX - SOUL_LEVEL_BASE);
    return out;
}

function counters(p: Bytes, tracked: ReadonlySet<DesEvidenceGroup>): Record<string, number> {
    const out: Record<string, number> = {};
    if (tracked.has('souls')) out['souls'] = bounded('souls', p.readInt32BE(PGD.souls), 0, SOULS_MAX);
    if (tracked.has('hp')) [out['hp'], out['hpMax']] = pool(p, 'HP', PGD.hp, PGD.hpMax);
    if (tracked.has('mp')) [out['mp'], out['mpMax']] = pool(p, 'MP', PGD.mp, PGD.mpMax);
    if (tracked.has('stamina'))
        [out['stamina'], out['staminaMax']] = pool(p, 'stamina', PGD.stamina, PGD.staminaMax);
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
    if (raw.area === AREA_NONE)
        return { phase: 'title', provenance, locationId: DES_MENUS.id, position: null, objectives: {}, flags: {} };
    const c = counters(raw.pgd, tracked);
    return {
        /* loading screens and cutscenes read as play: no run found what tells them apart (README) */
        phase: 'in_stage',
        provenance,
        locationId: getPlace(raw.area).id,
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
