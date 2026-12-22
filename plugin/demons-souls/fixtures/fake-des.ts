import { Bytes } from '@gameslate/sdk';
import type { GameMemory } from '@gameslate/sdk/plugin';
import {
    ARMOUR_SLOTS,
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
    WEAPON_SLOTS,
} from '../addresses.js';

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
    /** leaves the event flags unmapped */
    noEventFlags?: boolean;
    /** overrides a chain's pointer: [address, value] */
    pointers?: ReadonlyArray<readonly [number, number]>;
}

const TOC = 0x01900000;
const FLAGS_SLOT_TARGET = 0x01a00000;
const FLAGS = 0x30100000;
const PGD_HOLDER = 0x30200000;
const PGD_AT = 0x30200800;
const RECORDS_AT = 0x30400000;

/** guest address → byte, only where a test wrote */
export type FakeGuest = Map<number, number>;

function setWord(mem: FakeGuest, at: number, value: number) {
    const b = new DataView(new ArrayBuffer(4));
    b.setUint32(0, value >>> 0);
    for (let i = 0; i < 4; i++) mem.set(at + i, b.getUint8(i));
}

export function fakeDesGuest(f: FakeDes = {}): FakeGuest {
    const mem: FakeGuest = new Map();
    setWord(mem, FLAGS_TOC, TOC);
    setWord(mem, TOC + FLAGS_TOC_SLOT, FLAGS_SLOT_TARGET);
    setWord(mem, FLAGS_SLOT_TARGET, FLAGS);
    setWord(mem, FLAGS + FLAGS_AREA, f.area ?? 0x02010000);
    if (!f.noEventFlags) for (let i = 0; i < FLAGS_BYTES; i++) mem.set(FLAGS + i, 0);
    for (const n of f.eventFlags ?? []) mem.set(FLAGS + (n >> 3), (mem.get(FLAGS + (n >> 3)) ?? 0) | (1 << (n & 7)));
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
    for (const [at, value] of f.pointers ?? []) setWord(mem, at, value);
    return mem;
}

/** The addresses a test can point a chain at. */
export const FAKE_DES = { TOC, FLAGS_SLOT_TARGET, FLAGS, PGD_HOLDER, PGD_AT, RECORDS_AT } as const;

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
