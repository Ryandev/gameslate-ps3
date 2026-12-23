import type { Bytes, GameState } from '@gameslate/sdk';
import type { GameMemory, GamePlugin } from '@gameslate/sdk/plugin';
import {
    AREA_NONE,
    BLOCK_AREA,
    BLOCK_TOC,
    BLOCK_TOC_SLOT,
    ARMOUR_SLOTS,
    BARE_ARMOUR,
    CATEGORY,
    CHARACTER_PATH,
    CHARACTER_ROOT,
    CUTSCENE_BYTES,
    CUTSCENE_ROOT,
    CUTSCENE_SLOTS,
    DEMON_FLAG,
    EMPTY_HAND,
    EQUIP,
    FLAGS_AREA,
    FLAGS_BYTES,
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
    TENDENCY,
    TENDENCY_BYTES,
    TENDENCY_OFFSET,
    TENDENCY_STRIDE,
    TRANSFORM,
    TRANSFORM_BYTES,
    WEAPON_SLOTS,
} from './addresses.js';
import { DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { DES_AMMO, DES_ARMOUR, DES_CONSUMABLES, DES_MATERIALS, DES_WEAPONS, type DesGear } from './gear.js';
import { DES_KEYS, DES_RINGS, type DesItem } from './items.js';
import { treasureFlags } from './treasures.js';
import { DES_BOSSES, beatenFlag } from './manual.js';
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
 * up, its pointer still 0), and the ids in the equipment slots: the rings (NO_ITEM for none), the
 * hands and ammunition (WEAPON_SLOTS' order) and the armour (ARMOUR_SLOTS'). */
export interface DesCarried {
    readonly records: readonly DesRecord[] | null;
    readonly rings: readonly [number, number];
    readonly weapons: readonly number[];
    readonly armour: readonly number[];
}

/** Where the player's character stands (y is up) and its turn about the vertical, in radians. */
export interface DesStand {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yaw: number;
}

/** At the title (the area word AREA_NONE: no world loaded), or in a world: its area word, the
 * event flags (FLAGS_BYTES), the player's game data block (PGD_BYTES from its start), what they
 * carry, the tendencies (TENDENCY_BYTES; null while both groups are off or they aren't set up), where they
 * stand and whether a cutscene plays. The last two are null while a world loads: the game drops the
 * character and the cutscene player, the area word still naming the world it leaves (run des09). */
export type DesRaw =
    | { readonly kind: 'title' }
    | {
          readonly kind: 'play';
          readonly area: number;
          /** the block the player stands in, null while the game has none (a load) */
          readonly block: number | null;
          readonly eventFlags: Bytes;
          readonly pgd: Bytes;
          readonly carried: DesCarried;
          readonly tendency: Bytes | null;
          readonly stand: DesStand | null;
          readonly cutscene: boolean | null;
      };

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

const worldOf = (area: number): number => area >>> 24;

/* the area word of the block the player stands in; null where the game has none yet, or while it's one of
 * another world than the one loaded, a load's */
function readBlock(memory: GameMemory, area: number, miss: Miss): number | null {
    const toc = pointerAt(memory, BLOCK_TOC, "the block's table pointer", miss);
    const slot = toc === null ? null : pointerAt(memory, toc + BLOCK_TOC_SLOT, "the block's slot", miss);
    const holder = slot === null ? null : pointerAt(memory, slot, "the block's holder", miss);
    const block = holder === null ? null : wordAt(memory, holder + BLOCK_AREA, 'the block word', miss);
    return block !== null && worldOf(block) === worldOf(area) ? block : null;
}

/* The chains' roots sit in the executable's data, which reads as nothing until it's loaded */
function readFlagManager(memory: GameMemory, miss: Miss): number | null {
    const toc = pointerAt(memory, FLAGS_TOC, 'the flag table pointer', missSoft);
    if (toc === null) return null;
    const slot = pointerAt(memory, toc + FLAGS_TOC_SLOT, 'the flag manager slot', miss);
    if (slot === null) return null;
    return pointerAt(memory, slot, 'the flag manager', miss);
}

function readPgd(memory: GameMemory, miss: Miss): { pgd: Bytes; carried: DesCarried; root: number } | null {
    const root = pointerAt(memory, PGD_ROOT, 'the game data root', missSoft);
    if (root === null) return null;
    const at = pointerAt(memory, root + PGD_ROOT_OFFSET, 'the game data', miss);
    if (at === null) return null;
    const pgd = memory.read(BigInt(at), PGD_BYTES) ?? miss('the game data block', at);
    if (pgd === null) return null;
    const carried = readCarried(memory, at, miss);
    return carried === null ? null : { pgd, carried, root };
}

function readTendency(memory: GameMemory, root: number, miss: Miss): Bytes | null {
    const at = pointerAt(memory, root + TENDENCY_OFFSET, 'the tendencies', miss);
    return at === null ? null : (memory.read(BigInt(at), TENDENCY_BYTES) ?? miss('the tendency block', at));
}

type StandRead =
    | { kind: 'read'; stand: DesStand }
    /* a pointer on the way is 0: a world is loading */
    | { kind: 'gone' }
    | { kind: 'torn'; at: number; word: number | null };

function followStand(memory: GameMemory): StandRead {
    let at = CHARACTER_ROOT;
    for (const offset of [...CHARACTER_PATH, 0]) {
        const word = memory.read(BigInt(at), 4)?.readUInt32BE(0) ?? null;
        if (word === 0) return { kind: 'gone' };
        if (word === null || word < GUEST_MIN) return { kind: 'torn', at, word };
        at = word + offset;
    }
    const b = memory.read(BigInt(at), TRANSFORM_BYTES);
    if (b === null) return { kind: 'torn', at, word: null };
    return {
        kind: 'read',
        stand: {
            x: b.readFloatBE(TRANSFORM.x),
            y: b.readFloatBE(TRANSFORM.y),
            z: b.readFloatBE(TRANSFORM.z),
            yaw: b.readFloatBE(TRANSFORM.yaw),
        },
    };
}

/* the game may free the character while its chain is read, so a chain that leads nowhere is followed once
 * more from its root, which a load usually has cleared by then; still nowhere, the chain is taken as wrong */
const STAND_TRIES = 2;

function readStand(memory: GameMemory, miss: Miss): DesStand | null {
    for (let attempt = 1; ; attempt++) {
        const read = followStand(memory);
        switch (read.kind) {
            case 'read':
                return read.stand;
            case 'gone':
                return null;
            case 'torn':
                if (attempt < STAND_TRIES) continue;
                if (read.word === null) return miss('the character', read.at);
                throw new Error(`demons-souls: the character at ${hex(read.at)} is ${hex(read.word)}, outside the guest`);
        }
    }
}

/* called once the area is read, so the executable is loaded and its roots are mapped */
function readCutscene(memory: GameMemory, miss: Miss): boolean | null {
    const player = pointerAt(memory, CUTSCENE_ROOT, 'the cutscene player', miss);
    if (player === null) return null;
    const b = memory.read(BigInt(player), CUTSCENE_BYTES) ?? miss('the cutscene slots', player);
    return b === null ? null : CUTSCENE_SLOTS.some(slot => b.readUInt32BE(slot) !== 0);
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

/* the equipment and the inventory's head are read in one block, from the first hand's slot */
const HEAD = EQUIP.leftHand1;

/* the game may change the inventory between the count's read and the records' (an item used up
 * empties its record, then lowers the count), so a short read is tried once more on a fresh count */
const INVENTORY_TRIES = 2;

function readCarried(memory: GameMemory, pgd: number, miss: Miss): DesCarried | null {
    for (let attempt = 1; ; attempt++) {
        const head = memory.read(BigInt(pgd + HEAD), INVENTORY_RECORDS + 4 - HEAD);
        if (head === null) return miss('the equipment', pgd + HEAD);
        const word = (at: number) => head.readUInt32BE(at - HEAD);
        const worn = {
            rings: [word(EQUIP.ring1), word(EQUIP.ring2)] as const,
            weapons: WEAPON_SLOTS.map(slot => word(EQUIP[slot])),
            armour: ARMOUR_SLOTS.map(slot => word(EQUIP[slot])),
        };
        const count = word(INVENTORY_COUNT);
        const capacity = word(INVENTORY_CAPACITY);
        /* more records in use than there's room for is no inventory: the chain or the layout is wrong */
        if (count > capacity)
            throw new Error(`demons-souls: the inventory at ${hex(pgd)} counts ${count} records in room for ${capacity}`);
        const first = pointerAt(memory, pgd + INVENTORY_RECORDS, 'the inventory records', miss);
        /* the inventory isn't set up yet: the rest of the state still stands */
        if (first === null) return { records: null, ...worn };
        const read = readRecords(memory, first, count, capacity);
        switch (read.kind) {
            case 'read':
                return { records: read.records, ...worn };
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
export function readDesRaw(memory: GameMemory, tracked: ReadonlySet<DesEvidenceGroup> = DES_TRACKED): DesRaw | null {
    const read = (miss: Miss): DesRaw | null => {
        const manager = readFlagManager(memory, miss);
        if (manager === null) return null;
        const area = wordAt(memory, manager + FLAGS_AREA, 'the area word', miss);
        if (area === null) return null;
        /* the title needs no game data, which may not be set up yet */
        if (area === AREA_NONE) return { kind: 'title' };
        const eventFlags = memory.read(BigInt(manager), FLAGS_BYTES) ?? miss('the event flags', manager);
        if (eventFlags === null) return null;
        const data = readPgd(memory, miss);
        if (data === null) return null;
        const { pgd, carried, root } = data;
        const tendency = tracked.has('world-tendency') || tracked.has('character-tendency') ? readTendency(memory, root, miss) : null;
        const stand = readStand(memory, miss);
        const cutscene = readCutscene(memory, miss);
        const block = readBlock(memory, area, miss);
        /* the area changed under the reads: a load, whose character may already be the next world's */
        const moved = wordAt(memory, manager + FLAGS_AREA, 'the area word', miss) !== area;
        const world = moved ? { stand: null, cutscene: null } : { stand, cutscene };
        return { kind: 'play', area, block, eventFlags, pgd, carried, tendency, ...world };
    };
    /* a page not mapped yet must not pass for a pointer the game cleared (a load) */
    let missed = false;
    const first = read(() => {
        missed = true;
        return null;
    });
    if (first && !missed) return first;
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

export type DesTendency = -2 | -1 | 0 | 1 | 2;
/** A tendency's level in words. */
export const TENDENCY_WORDS = { '-2': 'Pure Black', '-1': 'Black', '0': 'Neutral', '1': 'White', '2': 'Pure White' } as const;

/* the bands follow the game's table of what each tendency brings about (QwcJudgeParam), whose last events
 * start at 180 and -180 and whose neutral ones span -49 to 49: named by Soulbrandt's `des_respec.cpp`,
 * checked on the player's disc */
const TENDENCY_PURE = 180;
const TENDENCY_NEUTRAL = 49;

/** The band a tendency falls in; none for a value that is no number, a wrong read. */
export function tendencyLevel(value: number): DesTendency | undefined {
    if (!Number.isFinite(value)) return undefined;
    if (value >= TENDENCY_PURE) return 2;
    if (value > TENDENCY_NEUTRAL) return 1;
    if (value >= -TENDENCY_NEUTRAL) return 0;
    if (value > -TENDENCY_PURE) return -1;
    return -2;
}

/** The worlds the game's World Tendency page draws, each by its area word's top byte, the way round it has them.
 * (The Nexus, 1, has a value the page doesn't draw; its broken archstone is 7.) */
export const TENDENCY_WORLDS = [
    { area: 2, counter: 'palaceTendency', name: 'Boletarian Palace' },
    { area: 6, counter: 'stonefangTendency', name: 'Stonefang Tunnel' },
    { area: 4, counter: 'latriaTendency', name: 'Tower of Latria' },
    { area: 3, counter: 'shrineTendency', name: 'Shrine of Storms' },
    { area: 5, counter: 'valleyTendency', name: 'Valley of Defilement' },
] as const;

/** The palace's top byte: the one world open from the start. */
const PALACE = 2;

/* the other worlds are named only once the palace's first demon is beaten, which opens them (DES-17): left out
 * of the state, not only off the page, so the AI isn't told of them either */
function tendencyCounters(tendency: Bytes, tracked: ReadonlySet<DesEvidenceGroup>, worldsOpen: boolean): Record<string, number> {
    const level = (counter: string, at: number): Array<[string, number]> => {
        const value = tendencyLevel(tendency.readFloatBE(at));
        return value === undefined ? [] : [[counter, value]];
    };
    const worlds = tracked.has('world-tendency') ? TENDENCY_WORLDS.filter(w => worldsOpen || w.area === PALACE) : [];
    return Object.fromEntries([
        ...(tracked.has('character-tendency') ? level('characterTendency', TENDENCY.character) : []),
        ...worlds.flatMap(w => level(w.counter, TENDENCY.worlds + (w.area - 1) * TENDENCY_STRIDE)),
    ]);
}

/* the character faces (-sin yaw, -cos yaw) in (x, z) (the walks, README); as a bearing on the map, z up the page
 * and x to the right, clockwise from the top */
const HALF_TURN = 180;
const FULL_TURN = 360;
function standPosition({ x, y, z, yaw }: DesStand): NonNullable<GameState['position']> {
    const bearing = ((yaw * HALF_TURN) / Math.PI + HALF_TURN) % FULL_TURN;
    return { x, y, z, headingDeg: (bearing + FULL_TURN) % FULL_TURN };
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

/** What the pack names an item, and which group reads it. */
export interface DesNamed {
    readonly itemId: string;
    readonly name: string;
    /* `inventory`: the rings and key items; `gear`: the rest, with their counts */
    readonly group: 'inventory' | 'gear';
    /* weapons, ammunition and armour can be worn: they get a worn flag while carried */
    readonly wearable: boolean;
    /* consumables, materials and ammunition come in numbers: a counter holds how many */
    readonly counted: boolean;
}

const named = (list: readonly DesItem[]): Array<[number, DesNamed]> =>
    list.map(([id, itemId, name]) => [id, { itemId, name, group: 'inventory', wearable: false, counted: false }]);
const gear = (
    list: readonly DesGear[],
    itemId: (id: number) => string,
    { wearable, counted }: { wearable: boolean; counted: boolean },
): Array<[number, DesNamed]> =>
    list.map(([id, name]) => [id, { itemId: itemId(id), name, group: 'gear', wearable, counted }]);
const WORN = { wearable: true, counted: false };
const COUNTED = { wearable: false, counted: true };

/** The catalogue's id for a weapon, a shield, a catalyst or a talisman; for arrows and bolts; for
 * armour; for consumables; for upgrade materials. */
export const weaponItemId = (id: number) => `weapon-${id}`;
export const ammoItemId = (id: number) => `ammo-${id}`;
export const armourItemId = (id: number) => `armour-${id}`;
export const consumableItemId = (id: number) => `consumable-${id}`;
export const materialItemId = (id: number) => `material-${id}`;

/* the catalogue's items by the game's id, per category word: an id outside them isn't one the
 * pack names (a demons' soul, an eye stone), so it's left out of `inventory` */
export const DES_NAMED: ReadonlyMap<number, ReadonlyMap<number, DesNamed>> = new Map([
    [
        CATEGORY.weapon,
        new Map([...gear(DES_WEAPONS, weaponItemId, WORN), ...gear(DES_AMMO, ammoItemId, { wearable: true, counted: true })]),
    ],
    [CATEGORY.armour, new Map(gear(DES_ARMOUR, armourItemId, WORN))],
    [CATEGORY.ring, new Map(named(DES_RINGS))],
    [
        CATEGORY.goods,
        new Map([
            ...named(DES_KEYS),
            ...gear(DES_CONSUMABLES, consumableItemId, COUNTED),
            ...gear(DES_MATERIALS, materialItemId, COUNTED),
        ]),
    ],
]);

/** The flag a ring, weapon, ammunition or armour worn sets: `worn-<its catalogue id>`. */
export const wornFlag = (itemId: string) => `worn-${itemId}`;
/** The flag a worn ring the catalogue doesn't name sets, with the game's id: `worn-unnamed-ring-<id>`. */
export const WORN_UNNAMED = 'worn-unnamed-ring-';
/** The same for a weapon or ammunition, and for armour, worn. */
export const WORN_UNNAMED_WEAPON = 'worn-unnamed-weapon-';
export const WORN_UNNAMED_ARMOUR = 'worn-unnamed-armour-';
/** Set while the hands', ammunition's and armour's slots are read with what's carried (the worn
 * group): the AI's "Nothing in hand" waits on it, since the rings' worn flags say nothing of them. */
export const WORN_READ = 'gear-worn-read';
/** The counter holding how many of a consumable, a material or an ammunition are carried. */
export const countCounter = (itemId: string) => `count-${itemId}`;

/* the catalogue items held, of the groups tracked: a record of the item, whatever its count, as
 * the inventory lists it */
function heldItems(records: readonly DesRecord[], tracked: ReadonlySet<DesEvidenceGroup>): DesNamed[] {
    const held = new Map<string, DesNamed>();
    for (const r of records) {
        const item = DES_NAMED.get(r.category)?.get(r.id);
        if (item && tracked.has(item.group)) held.set(item.itemId, item);
    }
    return [...held.values()];
}

/* how many of each counted item is carried, summed over its records */
function heldCounts(records: readonly DesRecord[]): Record<string, number> {
    const out: Record<string, number> = {};
    for (const r of records) {
        const item = DES_NAMED.get(r.category)?.get(r.id);
        if (!item?.counted) continue;
        const key = countCounter(item.itemId);
        out[key] = (out[key] ?? 0) + r.count;
    }
    return out;
}

/* every ring's worn flag: true for the ids in the two ring slots; a slot's id the catalogue
 * doesn't name is kept as its number, never dropped (fail-loud.md, "The game's own value") */
function ringFlags(carried: DesCarried): Record<string, boolean> {
    const worn = new Set(carried.rings);
    const flags: Record<string, boolean> = Object.fromEntries(
        DES_RINGS.map(([id, itemId]) => [wornFlag(itemId), worn.has(id)]),
    );
    const rings = DES_NAMED.get(CATEGORY.ring);
    for (const id of worn) if (id !== NO_ITEM && !rings?.has(id)) flags[`${WORN_UNNAMED}${id}`] = true;
    return flags;
}

/* every wearable's worn flag, false: nothing is worn at the title or before the inventory is set
 * up (a worn grid is one flag a slot, and a flag left out would draw some 1,700 slots not tracked) */
const WEARABLE_FLAGS: readonly string[] = [...DES_NAMED.values()].flatMap(m =>
    [...m.values()].filter(i => i.wearable).map(i => wornFlag(i.itemId)),
);
const noneWorn = (): Record<string, boolean> => Object.fromEntries(WEARABLE_FLAGS.map(k => [k, false]));

/* every weapon's, ammunition's and armour's worn flag: true while a slot holds it; an empty slot (no item, the bare fists, a bare armour id) wears
 * nothing, and an id the catalogue doesn't name is kept as its number */
function gearFlags(carried: DesCarried): Record<string, boolean> {
    const flags = noneWorn();
    const slots = [
        { ids: carried.weapons, category: CATEGORY.weapon, unnamed: WORN_UNNAMED_WEAPON, empty: (id: number) => id === EMPTY_HAND },
        { ids: carried.armour, category: CATEGORY.armour, unnamed: WORN_UNNAMED_ARMOUR, empty: (id: number) => BARE_ARMOUR.has(id) },
    ];
    const worn = new Set<string>();
    for (const { ids, category, unnamed, empty } of slots)
        for (const id of ids) {
            if (id === NO_ITEM || empty(id)) continue;
            const item = DES_NAMED.get(category)?.get(id);
            if (item) worn.add(item.itemId);
            else flags[`${unnamed}${id}`] = true;
        }
    for (const itemId of worn) flags[wornFlag(itemId)] = true;
    return flags;
}

/* every catalogue id each listing group names */
const UNREAD_IDS: ReadonlyArray<readonly ['inventory' | 'gear', readonly string[]]> = (['inventory', 'gear'] as const).map(
    group => [group, [...DES_NAMED.values()].flatMap(m => [...m.values()].filter(i => i.group === group).map(i => i.itemId))] as const,
);

interface CarriedState {
    flags: Record<string, boolean>;
    counters: Record<string, number>;
    inventory?: string[];
    inventoryUnread?: string[];
}

/* The title, and a world before the inventory is set up: no character's gear is loaded, so the
 * gear is nothing carried and nothing worn (the gear grids, one condition a slot over some 1,800
 * items, then draw nothing rather than every slot not tracked); the rings and key items, whose
 * grids show every slot, are unread. Gear left untracked stays out: unknown. */
function nothingCarried(tracked: ReadonlySet<DesEvidenceGroup>): CarriedState {
    if (!tracked.has('gear')) return { flags: {}, counters: {} };
    const unread = UNREAD_IDS.filter(([group]) => group !== 'gear').flatMap(([, ids]) => ids);
    return { flags: tracked.has('worn') ? noneWorn() : {}, counters: {}, inventory: [], inventoryUnread: unread };
}

/* what the inventory and the equipment give the state, for the groups tracked */
function carriedState(carried: DesCarried, tracked: ReadonlySet<DesEvidenceGroup>): CarriedState {
    const flags: Record<string, boolean> = tracked.has('equipment') ? ringFlags(carried) : {};
    const records = carried.records;
    const gearTracked = tracked.has('gear');
    if (records === null) {
        const none = nothingCarried(tracked);
        return { ...none, flags: { ...flags, ...none.flags } };
    }
    const held = heldItems(records, tracked);
    if (gearTracked && tracked.has('worn')) {
        Object.assign(flags, gearFlags(carried));
        flags[WORN_READ] = true;
    }
    const listed = tracked.has('inventory') || gearTracked;
    if (!listed) return { flags, counters: {} };
    /* a group left out while the other lists the inventory: its items are unread, not missing */
    const unread = UNREAD_IDS.filter(([group]) => !tracked.has(group)).flatMap(([, ids]) => ids);
    return {
        flags,
        counters: gearTracked ? heldCounts(records) : {},
        inventory: held.map(item => item.itemId),
        ...(unread.length > 0 ? { inventoryUnread: unread } : {}),
    };
}

/** Whether event flag `n` is set: bit (n & 7) of byte (n >> 3). */
export function eventFlagSet(flags: Bytes, n: number): boolean {
    return ((flags.readUInt8(n >> 3) >> (n & 7)) & 1) === 1;
}

/* each demon the manual names: beaten or not, from the flag its death sets */
function demonFlags(flags: Bytes): Record<string, boolean> {
    return Object.fromEntries(DES_BOSSES.map(boss => [beatenFlag(boss), eventFlagSet(flags, DEMON_FLAG[boss])]));
}

/* a load is seen by what it drops, so it ends when the new world's character is there, a few seconds before
 * the screen's NOW LOADING goes (README, Caveats) */
function playPhase(raw: Extract<DesRaw, { kind: 'play' }>, tracked: ReadonlySet<DesEvidenceGroup>): GameState['phase'] {
    if (!tracked.has('scenes')) return 'in_stage';
    if (raw.stand === null || raw.cutscene === null) return 'loading';
    return raw.cutscene ? 'cutscene' : 'in_stage';
}

/** The state for one read: the groups `tracked` leaves out aren't in it (unknown, not 0). */
export function desState(
    raw: DesRaw,
    asOf: number,
    tracked: ReadonlySet<DesEvidenceGroup> = DES_TRACKED,
): GameState {
    const provenance = { source: 'ram' as const, asOf };
    if (raw.kind === 'title') {
        const { flags, inventory, inventoryUnread } = nothingCarried(tracked);
        return {
            phase: 'title',
            provenance,
            locationId: DES_MENUS.id,
            position: null,
            ...(inventory ? { inventory } : {}),
            ...(inventoryUnread ? { inventoryUnread } : {}),
            objectives: {},
            flags,
        };
    }
    const carried = carriedState(raw.carried, tracked);
    const { counters: counts, inventory, inventoryUnread } = carried;
    const flags = tracked.has('demons') ? { ...carried.flags, ...demonFlags(raw.eventFlags) } : carried.flags;
    const c = {
        ...counters(raw.pgd, tracked),
        ...(raw.tendency ? tendencyCounters(raw.tendency, tracked, flags[beatenFlag('phalanx')] === true) : {}),
        ...counts,
    };
    const loading = raw.stand === null || raw.cutscene === null;
    return {
        phase: playPhase(raw, tracked),
        provenance,
        locationId: areaToPlace(raw.block ?? raw.area).id,
        position: tracked.has('position') && raw.stand && !loading ? standPosition(raw.stand) : null,
        ...(Object.keys(c).length > 0 ? { counters: c } : {}),
        /* swapped on a load: not read while the next world's may not be there yet */
        ...(tracked.has('treasures') && !loading ? { flagSets: treasureFlags(raw.area, raw.eventFlags) } : {}),
        ...(inventory ? { inventory } : {}),
        ...(inventoryUnread ? { inventoryUnread } : {}),
        objectives: {},
        flags,
    };
}

export const desSource: GamePlugin = {
    gameId: DES_GAME_ID,
    stateSchemaVersion: 2,
    capabilities: ['location', 'stats', 'map_2d'],
    supportedBuildIds: new Map([[DES_EU_BUILD, { region: "Demon's Souls (Europe, BLES00932, 01.00)" }]]),
    executableHints: [],
    createSession: memory => {
        /* a load clears the block, the area word staying: the block last read stands until the next */
        let last: { area: number; block: number } | null = null;
        return {
            poll: () => {
                const raw = readDesRaw(memory);
                if (raw?.kind !== 'play') {
                    last = null;
                    return raw ? desState(raw, Date.now()) : null;
                }
                const block = raw.block ?? (last?.area === raw.area ? last.block : null);
                last = block === null ? null : { area: raw.area, block };
                return desState({ ...raw, block }, Date.now());
            },
            close: () => undefined,
        };
    },
};
