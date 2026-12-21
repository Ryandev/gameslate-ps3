import type { Bytes, GameState } from '@gameslate/sdk';
import type { GameMemory, GamePlugin } from '@gameslate/sdk/plugin';
import {
    AREA_NONE,
    CATEGORY,
    EQUIP,
    FLAGS_AREA,
    FLAGS_TOC,
    FLAGS_TOC_SLOT,
    GUEST_MIN,
    INVENTORY_CAPACITY,
    INVENTORY_COUNT,
    INVENTORY_RECORD,
    INVENTORY_RECORDS,
    NO_ITEM,
    PGD,
    PGD_BYTES,
    PGD_ROOT,
    PGD_ROOT_OFFSET,
    STAT_STRIDE,
} from './addresses.js';
import { DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { DES_KEYS, DES_RINGS, type DesItem } from './items.js';
import { DES_MENUS, areaToPlace } from './places.js';

export const DES_GAME_ID = 'demons-souls';
/** The European disc, version 01.00, no update installed: TITLE_ID.APP_VER as the core reads them. */
export const DES_EU_BUILD = 'BLES00932.01.00';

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

/** One inventory record: its category word, the item's id and how many. */
export interface DesRecord {
    readonly category: number;
    readonly id: number;
    readonly count: number;
}

/** What the player carries: the inventory's records in use (null while the inventory isn't set
 * up, its pointer still 0), and the rings worn (ids, NO_ITEM for none). */
export interface DesCarried {
    readonly records: readonly DesRecord[] | null;
    readonly rings: readonly [number, number];
}

/** At the title (the area word AREA_NONE: no world loaded), or in a world: its area word, the
 * player's game data block (PGD_BYTES from its start) and what they carry. */
export type DesRaw =
    | { readonly kind: 'title' }
    | { readonly kind: 'play'; readonly area: number; readonly pgd: Bytes; readonly carried: DesCarried };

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

function readPgd(memory: GameMemory, miss: Miss): { pgd: Bytes; carried: DesCarried } | null {
    const root = pointerAt(memory, PGD_ROOT, 'the game data root', missSoft);
    if (root === null) return null;
    const at = pointerAt(memory, root + PGD_ROOT_OFFSET, 'the game data', miss);
    if (at === null) return null;
    const pgd = memory.read(BigInt(at), PGD_BYTES) ?? miss('the game data block', at);
    if (pgd === null) return null;
    const carried = readCarried(memory, at, miss);
    return carried === null ? null : { pgd, carried };
}

/* records are read a page at a time, until as many in use as the count says are found */
const RECORDS_PER_READ = 128;

type RecordsRead = { kind: 'read'; records: DesRecord[] } | { kind: 'short'; found: number } | { kind: 'unmapped'; at: number };

function readRecords(memory: GameMemory, first: number, count: number, capacity: number): RecordsRead {
    const records: DesRecord[] = [];
    for (let from = 0; records.length < count && from < capacity; from += RECORDS_PER_READ) {
        const n = Math.min(RECORDS_PER_READ, capacity - from);
        const at = first + from * INVENTORY_RECORD;
        const page = memory.read(BigInt(at), n * INVENTORY_RECORD);
        if (page === null) return { kind: 'unmapped', at };
        for (let i = 0; i < n && records.length < count; i++) {
            const r = i * INVENTORY_RECORD;
            const category = page.readUInt32BE(r);
            if (category === NO_ITEM) continue;
            records.push({ category, id: page.readUInt32BE(r + 4), count: page.readUInt32BE(r + 8) });
        }
    }
    return records.length < count ? { kind: 'short', found: records.length } : { kind: 'read', records };
}

/* the game may change the inventory between the count's read and the records' (an item used up
 * empties its record, then lowers the count), so a short read is tried once more on a fresh count */
const INVENTORY_TRIES = 2;

function readCarried(memory: GameMemory, pgd: number, miss: Miss): DesCarried | null {
    for (let attempt = 1; ; attempt++) {
        const head = memory.read(BigInt(pgd + EQUIP.ring1), INVENTORY_RECORDS + 4 - EQUIP.ring1);
        if (head === null) return miss('the equipment', pgd + EQUIP.ring1);
        const word = (at: number) => head.readUInt32BE(at - EQUIP.ring1);
        const rings: [number, number] = [word(EQUIP.ring1), word(EQUIP.ring2)];
        const count = word(INVENTORY_COUNT);
        const capacity = word(INVENTORY_CAPACITY);
        /* more records in use than there's room for is no inventory: the chain or the layout is wrong */
        if (count > capacity)
            throw new Error(`demons-souls: the inventory at ${hex(pgd)} counts ${count} records in room for ${capacity}`);
        const first = pointerAt(memory, pgd + INVENTORY_RECORDS, 'the inventory records', miss);
        /* the inventory isn't set up yet: the rest of the state still stands */
        if (first === null) return { records: null, rings };
        const read = readRecords(memory, first, count, capacity);
        switch (read.kind) {
            case 'read':
                return { records: read.records, rings };
            case 'unmapped':
                return miss('the inventory', read.at);
            case 'short':
                if (attempt < INVENTORY_TRIES) continue;
                throw new Error(`demons-souls: the inventory holds ${read.found} records, its count says ${count}`);
        }
    }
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
        const data = readPgd(memory, miss);
        return data === null ? null : { kind: 'play', area, ...data };
    };
    const first = read(missSoft);
    if (first) return first;
    memory.refreshMappings();
    return read(missLoud);
}

/* Souls, the pools and the stats are shown as the game holds them, past what play allows too (a
 * hacked save's 1,000 stats or HP over its maximum): the pinned build rules out wrong memory, so
 * a range check here would only hide the game's own number (decided 2026-12-17, fail-loud.md). */

/* a pool (HP, MP, stamina): now, and the maximum in effect; stamina goes into debt, below 0, when
 * an action is started on a little of it (ds22 held -14 of 95, the HUD's bar empty) */
function pool(p: Bytes, at: number, atMax: number): [number, number] {
    return [p.readInt32BE(at), p.readInt32BE(atMax)];
}

function statCounters(p: Bytes): Record<string, number> {
    const out: Record<string, number> = {};
    let sum = 0;
    DES_STATS.forEach((stat, i) => {
        const value = p.readInt32BE(PGD.stats + i * STAT_STRIDE);
        out[stat] = value;
        sum += value;
    });
    out['soulLevel'] = sum - SOUL_LEVEL_BASE;
    return out;
}

function counters(p: Bytes, tracked: ReadonlySet<DesEvidenceGroup>): Record<string, number> {
    const out: Record<string, number> = {};
    if (tracked.has('souls')) out['souls'] = p.readInt32BE(PGD.souls);
    if (tracked.has('hp')) [out['hp'], out['hpMax']] = pool(p, PGD.hp, PGD.hpMax);
    if (tracked.has('mp')) [out['mp'], out['mpMax']] = pool(p, PGD.mp, PGD.mpMax);
    if (tracked.has('stamina')) [out['stamina'], out['staminaMax']] = pool(p, PGD.stamina, PGD.staminaMax);
    if (tracked.has('stats')) Object.assign(out, statCounters(p));
    return out;
}

/* the catalogue's items by the game's id, per category word: an id outside them isn't one the
 * pack names (a weapon, a grass, a demons' soul), so it's left out of `inventory` */
const NAMED: ReadonlyMap<number, ReadonlyMap<number, DesItem>> = new Map([
    [CATEGORY.ring, new Map(DES_RINGS.map(item => [item[0], item]))],
    [CATEGORY.goods, new Map(DES_KEYS.map(item => [item[0], item]))],
]);

/** The flag a ring worn sets: `worn-<its catalogue id>`. */
export const wornFlag = (itemId: string) => `worn-${itemId}`;
/** The flag a worn ring the catalogue doesn't name sets, with the game's id: `worn-unnamed-ring-<id>`. */
export const WORN_UNNAMED = 'worn-unnamed-ring-';

/* the catalogue items held: a record of the item, whatever its count, as the inventory lists it */
function heldItems(records: readonly DesRecord[]): string[] {
    const held = new Set<string>();
    for (const r of records) {
        const item = NAMED.get(r.category)?.get(r.id);
        if (item) held.add(item[1]);
    }
    return [...held];
}

/* every ring's worn flag: true for the ids in the two ring slots; a slot's id the catalogue
 * doesn't name is kept as its number, never dropped (fail-loud.md, "The game's own value") */
function wornFlags(carried: DesCarried): Record<string, boolean> {
    const worn = new Set(carried.rings);
    const flags: Record<string, boolean> = Object.fromEntries(
        DES_RINGS.map(([id, itemId]) => [wornFlag(itemId), worn.has(id)]),
    );
    const named = NAMED.get(CATEGORY.ring);
    for (const id of worn) if (id !== NO_ITEM && !named?.has(id)) flags[`${WORN_UNNAMED}${id}`] = true;
    return flags;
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
    const flags = tracked.has('equipment') ? wornFlags(raw.carried) : {};
    return {
        /* loading screens and cutscenes read as play: no run found what tells them apart (README) */
        phase: 'in_stage',
        provenance,
        locationId: areaToPlace(raw.area).id,
        position: null,
        ...(Object.keys(c).length > 0 ? { counters: c } : {}),
        ...(tracked.has('inventory') && raw.carried.records ? { inventory: heldItems(raw.carried.records) } : {}),
        objectives: {},
        flags,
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
