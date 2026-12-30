import { Bytes } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import {
    ARMOUR_SLOTS,
    CHARACTER,
    CHARACTER_BYTES,
    CHARACTER_COUNT,
    CHARACTER_LIST,
    IN_PLAY,
    TEAM_ENEMY,
    BLOCK_AREA,
    BLOCK_TOC,
    BLOCK_TOC_SLOT,
    CHARACTER_PATH,
    CHARACTER_ROOT,
    CUTSCENE_BYTES,
    CUTSCENE_ROOT,
    CUTSCENE_SLOTS,
    EMPTY_HAND,
    EQUIP,
    FLAGS_AREA,
    FLAGS_BYTES,
    FLAGS_TOC,
    FLAGS_TOC_SLOT,
    INVENTORY_CAPACITY,
    INVENTORY_COUNT,
    INVENTORY_RECORD,
    INVENTORY_RECORDS,
    NO_ITEM,
    PGD,
    PGD_ROOT,
    PGD_ROOT_OFFSET,
    STAT_STRIDE,
    TENDENCY,
    TENDENCY_AREAS,
    TENDENCY_BYTES,
    TENDENCY_OFFSET,
    TENDENCY_STRIDE,
    TRANSFORM,
    TRANSFORM_BYTES,
    WEAPON_SLOTS,
    WORLD_FLAGS,
    WORLD_FLAGS_BYTES,
    WORLD_FLAGS_STRIDE,
} from '../addresses.js';

/** Someone in the world: an enemy in play, alive, at the player's default place, but for what a test sets. */
export interface FakeCharacter {
    readonly entity?: number;
    /** its row in the character table */
    readonly param?: number;
    /** the part that places it; the one the player is in by default */
    readonly part?: number;
    readonly team?: number;
    readonly hp?: number;
    readonly hpMax?: number;
    readonly inPlay?: number;
    readonly stand?: readonly [number, number, number, number];
}

/*
 * Hand-made Demon's Souls memory for tests: the guest's words the pack reads, at the addresses
 * addresses.ts names, the chains' targets at made-up heap addresses. Values are made up to cover
 * the decoder's branches; none is copied from a save or a run.
 */

export interface FakeDes {
    area?: number;
    souls?: number;
    hp?: readonly [number, number];
    mp?: readonly [number, number];
    stamina?: readonly [number, number];
    /** the eight stats, in the Status screen's order */
    stats?: readonly [number, number, number, number, number, number, number, number];
    /** inventory records in order: [category word, id, count], or 'empty' for a record no item uses */
    records?: ReadonlyArray<readonly [number, number, number] | 'empty'>;
    /** the inventory's count, when a test needs it to disagree with the records */
    count?: number;
    /** the records' room (2048 by default) */
    capacity?: number;
    /** the two ring slots' ids (NO_ITEM: empty) */
    rings?: readonly [number, number];
    /** the weapon slots' ids in WEAPON_SLOTS' order: the four hands (EMPTY_HAND by default), then
     * the arrows and bolts (NO_ITEM) */
    weapons?: readonly [number, number, number, number, number, number];
    /** the armour slots' ids in ARMOUR_SLOTS' order (the bare ids by default) */
    armour?: readonly [number, number, number, number];
    /** the event flags set (every other one clear) */
    eventFlags?: readonly number[];
    /** the flags set in another world's own bank: [the world, the flag] */
    worldFlags?: ReadonlyArray<readonly [number, number]>;
    /** leaves the event flags unmapped */
    noEventFlags?: boolean;
    /** where the character stands: x, y (up), z, and its turn in radians */
    stand?: readonly [number, number, number, number];
    /** everyone else in the world's list, in order */
    characters?: readonly FakeCharacter[];
    /** which of the four cutscene slots plays one */
    cutsceneSlot?: number;
    /** a world loading: no character and no cutscene player */
    loading?: boolean;
    /** the character's tendency, then the seven areas' in use (their own copies lie at the
     * other end of the scale) */
    tendency?: readonly [number, readonly number[]];
    /** the block the player stands in (the area loaded by default) */
    block?: number;
    /** overrides a chain's pointer: [address, value] */
    pointers?: ReadonlyArray<readonly [number, number]>;
}

const DEFAULT_AREA = 0x02010000;
const TOC = 0x01900000;
const FLAGS_SLOT_TARGET = 0x01a00000;
const FLAGS = 0x30100000;
const PGD_HOLDER = 0x30200000;
const PGD_AT = 0x30200800;
const RECORDS_AT = 0x30400000;
const TENDENCY_AT = 0x30600000;
const CHARACTER_MANAGER = 0x30700000;
const CHARACTER_AT = 0x30701000;
const MOVEMENT_AT = 0x30702000;
const TRANSFORM_AT = 0x30703000;
const CHARACTER_LIST_AT = 0x30a00000;
/* each of them: the character, its movement and its transform, a stride apart */
const OTHERS_AT = 0x30b00000;
const OTHERS_STRIDE = 0x1000;
const OTHERS_MOVEMENT = 0x800;
const OTHERS_TRANSFORM = 0xc00;
const CUTSCENE_AT = 0x30800000;
const BLOCK_TABLE = 0x01910000;
const BLOCK_SLOT = 0x01a10000;
const BLOCK_HOLDER = 0x30900000;
const CUTSCENE_PLAYING = 0x30801000;

/** guest address → byte, only where a test wrote */
export type FakeGuest = Map<number, number>;

function setWord(mem: FakeGuest, at: number, value: number) {
    const b = new DataView(new ArrayBuffer(4));
    b.setUint32(0, value >>> 0);
    for (let i = 0; i < 4; i++) mem.set(at + i, b.getUint8(i));
}

function setFloat(mem: FakeGuest, at: number, value: number) {
    const b = new DataView(new ArrayBuffer(4));
    b.setFloat32(0, value);
    setWord(mem, at, b.getUint32(0));
}

function setStand(mem: FakeGuest, at: number, [x, y, z, yaw]: readonly [number, number, number, number]) {
    for (let i = 0; i < TRANSFORM_BYTES; i += 4) setWord(mem, at + i, 0);
    setFloat(mem, at + TRANSFORM.x, x);
    setFloat(mem, at + TRANSFORM.y, y);
    setFloat(mem, at + TRANSFORM.z, z);
    setFloat(mem, at + TRANSFORM.yaw, yaw);
}

function setCharacters(mem: FakeGuest, characters: readonly FakeCharacter[], area: number) {
    for (let i = 0; i < CHARACTER_COUNT + 4; i += 4) setWord(mem, CHARACTER_MANAGER + i, 0);
    setWord(mem, CHARACTER_MANAGER + CHARACTER_LIST, characters.length > 0 ? CHARACTER_LIST_AT : 0);
    setWord(mem, CHARACTER_MANAGER + CHARACTER_COUNT, characters.length);
    characters.forEach((c, i) => {
        const at = OTHERS_AT + i * OTHERS_STRIDE;
        setWord(mem, CHARACTER_LIST_AT + i * 4, at);
        /* the words between are never 0, so a test sees which the decoder reads */
        for (let w = 0; w < CHARACTER_BYTES; w += 4) setWord(mem, at + w, 7);
        setWord(mem, at + CHARACTER.inPlay, c.inPlay ?? IN_PLAY);
        setWord(mem, at + CHARACTER.movement, at + OTHERS_MOVEMENT);
        setWord(mem, at + CHARACTER.part, c.part ?? (area >>> 16) & 0xff);
        setWord(mem, at + CHARACTER.team, c.team ?? TEAM_ENEMY);
        setWord(mem, at + CHARACTER.param, c.param ?? 0);
        setWord(mem, at + CHARACTER.entity, c.entity ?? -1);
        setWord(mem, at + CHARACTER.hp, c.hp ?? 74);
        setWord(mem, at + CHARACTER.hpMax, c.hpMax ?? 74);
        setWord(mem, at + OTHERS_MOVEMENT + CHARACTER_PATH[2], at + OTHERS_TRANSFORM);
        setStand(mem, at + OTHERS_TRANSFORM, c.stand ?? DEFAULT_STAND);
    });
}

const DEFAULT_STAND = [3, 40, -7, 0] as const;

/* the character, the cutscene player and the tendencies */
function setWorld(mem: FakeGuest, f: FakeDes) {
    setWord(mem, PGD_HOLDER + TENDENCY_OFFSET, TENDENCY_AT);
    const [character, areas] = f.tendency ?? [0, []];
    /* the player's own copies too, past what the pack reads; the words between values are never read */
    for (let i = 0; i < TENDENCY_BYTES + TENDENCY_AREAS * TENDENCY_STRIDE; i += 4) setFloat(mem, TENDENCY_AT + i, 200);
    setFloat(mem, TENDENCY_AT + TENDENCY.character, character);
    Array.from({ length: TENDENCY_AREAS }, (_, i) => areas[i] ?? 0).forEach((v, i) => {
        setFloat(mem, TENDENCY_AT + TENDENCY.worlds + i * TENDENCY_STRIDE, v);
        setFloat(mem, TENDENCY_AT + TENDENCY_BYTES + i * TENDENCY_STRIDE, v > 0 ? -200 : 200);
    });
    const chain = [CHARACTER_MANAGER, CHARACTER_AT, MOVEMENT_AT, TRANSFORM_AT];
    setWord(mem, CHARACTER_ROOT, f.loading ? 0 : CHARACTER_MANAGER);
    CHARACTER_PATH.forEach((offset, i) => setWord(mem, (chain[i] ?? 0) + offset, chain[i + 1] ?? 0));
    setStand(mem, TRANSFORM_AT, f.stand ?? DEFAULT_STAND);
    setCharacters(mem, f.characters ?? [], f.block ?? f.area ?? DEFAULT_AREA);
    setWord(mem, BLOCK_TOC, BLOCK_TABLE);
    setWord(mem, BLOCK_TABLE + BLOCK_TOC_SLOT, BLOCK_SLOT);
    setWord(mem, BLOCK_SLOT, BLOCK_HOLDER);
    setWord(mem, BLOCK_HOLDER + BLOCK_AREA, f.block ?? f.area ?? DEFAULT_AREA);
    setWord(mem, CUTSCENE_ROOT, f.loading ? 0 : CUTSCENE_AT);
    /* the words between the slots are never 0, so a test sees which the decoder reads */
    for (let i = 0; i < CUTSCENE_BYTES; i += 4) setWord(mem, CUTSCENE_AT + i, 1);
    CUTSCENE_SLOTS.forEach((slot, i) => setWord(mem, CUTSCENE_AT + slot, i === f.cutsceneSlot ? CUTSCENE_PLAYING : 0));
}

export function fakeDesGuest(f: FakeDes = {}): FakeGuest {
    const mem: FakeGuest = new Map();
    setWord(mem, FLAGS_TOC, TOC);
    setWord(mem, TOC + FLAGS_TOC_SLOT, FLAGS_SLOT_TARGET);
    setWord(mem, FLAGS_SLOT_TARGET, FLAGS);
    setWord(mem, FLAGS + FLAGS_AREA, f.area ?? DEFAULT_AREA);
    if (!f.noEventFlags) for (let i = 0; i < FLAGS_BYTES; i++) mem.set(FLAGS + i, 0);
    for (const n of f.eventFlags ?? []) mem.set(FLAGS + (n >> 3), (mem.get(FLAGS + (n >> 3)) ?? 0) | (1 << (n & 7)));
    for (let i = 0; i < WORLD_FLAGS_BYTES; i++) mem.set(FLAGS + WORLD_FLAGS + i, 0);
    for (const [world, n] of f.worldFlags ?? []) {
        const at = FLAGS + WORLD_FLAGS + (world - 1) * WORLD_FLAGS_STRIDE + (n >> 3);
        mem.set(at, (mem.get(at) ?? 0) | (1 << (n & 7)));
    }
    setWord(mem, PGD_ROOT, PGD_HOLDER);
    setWord(mem, PGD_HOLDER + PGD_ROOT_OFFSET, PGD_AT);
    const [hp, hpMax] = f.hp ?? [480, 520];
    const [mp, mpMax] = f.mp ?? [30, 44];
    const [st, stMax] = f.stamina ?? [70, 102];
    for (let i = 0; i < 0x80; i += 4) setWord(mem, PGD_AT + i, 0);
    /* each pool's third word, the body's maximum, differs from the maximum in effect, and each
     * stat's equipped value from its base, so a test sees which word the decoder reads */
    for (const [at, now, max] of [
        [PGD.hp, hp, hpMax],
        [PGD.mp, mp, mpMax],
        [PGD.stamina, st, stMax],
    ] as const) {
        setWord(mem, PGD_AT + at, now);
        setWord(mem, PGD_AT + at + 4, max);
        setWord(mem, PGD_AT + at + 8, max + 7);
    }
    (f.stats ?? [15, 11, 13, 14, 12, 9, 10, 11]).forEach((s, i) => {
        setWord(mem, PGD_AT + PGD.stats + i * STAT_STRIDE, s);
        setWord(mem, PGD_AT + PGD.stats + i * STAT_STRIDE + 4, s + 1);
    });
    setWord(mem, PGD_AT + PGD.souls, f.souls ?? 4321);
    for (let i = EQUIP.leftHand1; i < INVENTORY_RECORDS + 4; i += 4) setWord(mem, PGD_AT + i, 0);
    const weapons = f.weapons ?? [EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, NO_ITEM, NO_ITEM];
    WEAPON_SLOTS.forEach((slot, i) => setWord(mem, PGD_AT + EQUIP[slot], weapons[i] ?? NO_ITEM));
    /* bare by default, as the game keeps an empty armour slot (101700 the bare head, run ds30) */
    const armour = f.armour ?? [101700, 201700, 301500, 401500];
    ARMOUR_SLOTS.forEach((slot, i) => setWord(mem, PGD_AT + EQUIP[slot], armour[i] ?? NO_ITEM));
    const [ring1, ring2] = f.rings ?? [NO_ITEM, NO_ITEM];
    setWord(mem, PGD_AT + EQUIP.ring1, ring1);
    setWord(mem, PGD_AT + EQUIP.ring2, ring2);
    const records = f.records ?? [];
    const capacity = f.capacity ?? 2048;
    setWord(mem, PGD_AT + INVENTORY_COUNT, f.count ?? records.filter(r => r !== 'empty').length);
    setWord(mem, PGD_AT + INVENTORY_CAPACITY, capacity);
    setWord(mem, PGD_AT + INVENTORY_RECORDS, RECORDS_AT);
    /* the whole room is mapped, every unused record marked so, as the game keeps them */
    for (let i = 0; i < capacity; i++) {
        const at = RECORDS_AT + i * INVENTORY_RECORD;
        const r = records[i];
        for (let w = 0; w < INVENTORY_RECORD; w += 4) setWord(mem, at + w, 0);
        if (r === undefined || r === 'empty') setWord(mem, at, NO_ITEM);
        else r.forEach((word, k) => setWord(mem, at + k * 4, word));
    }
    setWorld(mem, f);
    for (const [at, value] of f.pointers ?? []) setWord(mem, at, value);
    return mem;
}

/** The addresses a test can point a chain at. */
export const FAKE_DES = { CHARACTER_LIST_AT, OTHERS_AT, OTHERS_STRIDE, OTHERS_MOVEMENT, OTHERS_TRANSFORM, TOC, FLAGS_SLOT_TARGET, FLAGS, PGD_HOLDER, PGD_AT, RECORDS_AT, TENDENCY_AT, CHARACTER_MANAGER, CHARACTER_AT, MOVEMENT_AT, TRANSFORM_AT, CUTSCENE_AT, BLOCK_TABLE, BLOCK_SLOT, BLOCK_HOLDER } as const;

/**
 * GameMemory over a fake guest: a read touching a byte no test wrote reads as unmapped (null),
 * as RPCS3's unallocated pages do. `mapLater` bytes appear only after refreshMappings.
 */
export function fakeDesMemory(mem: FakeGuest, mapLater?: FakeGuest): GameMemory & { refreshes: number } {
    const live = new Map(mem);
    const out = {
        refreshes: 0,
        buildId: 'BLES00932.01.00',
        commandLine: [],
        moduleBase: 0n,
        read: (address: bigint, length: number) => {
            const start = Number(address);
            const bytes = new Uint8Array(length);
            for (let i = 0; i < length; i++) {
                const b = live.get(start + i);
                if (b === undefined) return null;
                bytes[i] = b;
            }
            return new Bytes(bytes);
        },
        isValidRange: () => true,
        resolveSymbol: () => null,
        refreshMappings: () => {
            out.refreshes++;
            for (const [k, v] of mapLater ?? []) live.set(k, v);
        },
    };
    return out;
}
