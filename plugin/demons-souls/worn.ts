import type { CatalogueCounter, CatalogueLayout, GameState } from '@mabelguide/sdk';
import { ARMOUR_SLOTS, BARE_ARMOUR, EMPTY_HAND, NO_ITEM, WEAPON_SLOTS } from './addresses.js';
import { DES_AMMO, DES_ARMOUR, DES_WEAPONS, type DesGear } from './gear.js';
import { DES_RINGS } from './items.js';

/*
 * What's in hand and worn: a counter a slot of the equipment screen, holding the id of the item in it, which the
 * catalogue's `display` names. An empty slot has none, so the page draws what's there and nothing else, whatever
 * else the state lacks (a grid of every weapon, each on its own flag, drew all of them where a state had no flags:
 * 2026-12-23).
 */

/** The ids in the equipment's slots: WEAPON_SLOTS' order, ARMOUR_SLOTS', the two rings. */
export interface DesWorn {
    readonly weapons: readonly number[];
    readonly armour: readonly number[];
    readonly rings: readonly number[];
}

interface WornSlot {
    readonly counter: string;
    /** as the equipment screen has the slot: a hand has two, one in use */
    readonly label: string;
}
interface WornKind {
    readonly layout: string;
    readonly title: string;
    /** what an item the tables lack is called to the AI, with its id */
    readonly noun: string;
    /** set while the slots are read: "nothing in hand" waits on it */
    readonly read: string;
    readonly slots: readonly WornSlot[];
    readonly ids: (worn: DesWorn) => readonly number[];
    readonly isEmpty: (id: number) => boolean;
    readonly names: (slot: WornSlot) => Readonly<Record<string, string>>;
}

const namesOf = (list: readonly DesGear[]): Readonly<Record<string, string>> => Object.fromEntries(list.map(([id, name]) => [String(id), name]));
const WEAPON_NAMES = namesOf(DES_WEAPONS);
const AMMO_NAMES = namesOf(DES_AMMO);
const ARMOUR_NAMES = namesOf(DES_ARMOUR);
const RING_NAMES: Readonly<Record<string, string>> = Object.fromEntries(DES_RINGS.map(([id, , name]) => [String(id), name]));

const SLOT_LABEL: Readonly<Record<(typeof WEAPON_SLOTS)[number] | (typeof ARMOUR_SLOTS)[number], string>> = {
    leftHand1: 'Left Hand 1',
    rightHand1: 'Right Hand 1',
    leftHand2: 'Left Hand 2',
    rightHand2: 'Right Hand 2',
    arrows: 'Arrows',
    bolts: 'Bolts',
    helmet: 'Helmet',
    chest: 'Chest',
    gauntlets: 'Gauntlets',
    leggings: 'Leggings',
};
const wornSlot = (slot: keyof typeof SLOT_LABEL): WornSlot => ({ counter: `worn-${slot}`, label: SLOT_LABEL[slot] });
const isAmmo = ({ label }: WornSlot): boolean => label === SLOT_LABEL.arrows || label === SLOT_LABEL.bolts;

export const HANDS: WornKind = {
    layout: 'in-hand',
    title: 'In Hand',
    noun: 'weapon',
    read: 'hands-read',
    slots: WEAPON_SLOTS.map(wornSlot),
    ids: worn => worn.weapons,
    isEmpty: id => id === NO_ITEM || id === EMPTY_HAND,
    names: slot => (isAmmo(slot) ? AMMO_NAMES : WEAPON_NAMES),
};
export const ARMOUR_WORN: WornKind = {
    layout: 'armour-worn',
    title: 'Armour Worn',
    noun: 'armour',
    read: 'armour-worn-read',
    slots: ARMOUR_SLOTS.map(wornSlot),
    ids: worn => worn.armour,
    isEmpty: id => id === NO_ITEM || BARE_ARMOUR.has(id),
    names: () => ARMOUR_NAMES,
};
export const RINGS_WORN: WornKind = {
    layout: 'rings-worn',
    title: 'Rings Worn',
    noun: 'ring',
    read: 'rings-worn-read',
    slots: [1, 2].map(n => ({ counter: `worn-ring${n}`, label: `Ring ${n}` })),
    ids: worn => worn.rings,
    isEmpty: id => id === NO_ITEM,
    names: () => RING_NAMES,
};
const KINDS = [HANDS, ARMOUR_WORN, RINGS_WORN] as const;

/** A kind's slots as the state carries them: the id in each that holds something. */
export function wornState(kind: WornKind, worn: DesWorn): { counters: Record<string, number>; flags: Record<string, boolean> } {
    const ids = kind.ids(worn);
    if (ids.length !== kind.slots.length) throw new Error(`${kind.title}: ${ids.length} ids for ${kind.slots.length} slots`);
    const held = kind.slots.map(({ counter }, i) => [counter, ids[i] ?? NO_ITEM] as const).filter(([, id]) => !kind.isEmpty(id));
    return { counters: Object.fromEntries(held), flags: { [kind.read]: true } };
}

export const WORN_COUNTERS: readonly CatalogueCounter[] = KINDS.flatMap(kind =>
    kind.slots.map(slot => ({ id: slot.counter, label: slot.label, display: kind.names(slot), amount: true as const })),
);

/** Each kind's cards on the Inventory, a slot with nothing in it left out. */
export const WORN_LAYOUTS: readonly CatalogueLayout[] = KINDS.map(({ layout, title, slots }) => ({
    kind: 'counters' as const,
    id: layout,
    title,
    counters: slots.map(s => s.counter),
    hideMissing: true,
}));

/** What a kind's slots hold, by name (an item the tables lack by its id); undefined while they aren't read. */
export function wornNames(kind: WornKind, state: GameState): Array<{ slot: string; name: string }> | undefined {
    if (!state.flags[kind.read]) return undefined;
    return kind.slots.flatMap(slot => {
        const id = state.counters?.[slot.counter];
        return id === undefined ? [] : [{ slot: slot.label, name: kind.names(slot)[String(id)] ?? `${kind.noun} #${id}` }];
    });
}
