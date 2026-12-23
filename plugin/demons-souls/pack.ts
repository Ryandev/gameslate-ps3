import { themeFromSeeds, type Catalogue, type GamePack, type GameState } from '@gameslate/sdk';
import type { CatalogueSlot } from '@gameslate/sdk';
import { DES_AMMO, DES_ARMOUR, DES_CONSUMABLES, DES_MATERIALS, DES_WEAPONS, type DesGear } from './gear.js';
import { DES_KEYS, DES_RINGS, type DesItem } from './items.js';
import { DES_MANUAL } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { DES_PLACES } from './places.js';
import {
    DES_GAME_ID,
    WORN_UNNAMED,
    WORN_UNNAMED_ARMOUR,
    WORN_UNNAMED_WEAPON,
    TENDENCY_WORDS,
    TENDENCY_WORLDS,
    WORN_READ,
    ammoItemId,
    armourItemId,
    consumableItemId,
    countCounter,
    materialItemId,
    weaponItemId,
    wornFlag,
} from './source.js';
import { TREASURE_SETS } from './treasures.js';

const items = (list: readonly DesItem[], category: string) =>
    list.map(([, id, label]) => ({ id, label, category }));
const ids = (list: readonly DesItem[]) => list.map(([, id]) => id);

/* the weapons, ammunition, armour and goods by catalogue id, with their names */
const named = (list: readonly DesGear[], itemId: (id: number) => string) =>
    list.map(([id, label]) => ({ id: itemId(id), label }));
const WEAPONS = named(DES_WEAPONS, weaponItemId);
const AMMO = named(DES_AMMO, ammoItemId);
const ARMOUR = named(DES_ARMOUR, armourItemId);
const CONSUMABLES = named(DES_CONSUMABLES, consumableItemId);
const MATERIALS = named(DES_MATERIALS, materialItemId);
const COUNTED = [...AMMO, ...CONSUMABLES, ...MATERIALS];

/* A gear grid draws only what's carried (or worn): a slot for each of some 1,800 items would
 * otherwise fill the panel with what the player doesn't have. One condition a slot, since the app
 * parses the whole catalogue when it opens the pack; the source states nothing carried and nothing
 * worn at the title, so the grids draw nothing then rather than every slot unknown. */
const carriedSlots = (list: ReadonlyArray<{ id: string }>): CatalogueSlot[] =>
    list.map(({ id }) => ({ id, when: { has: id } }));
const wornSlots = (list: ReadonlyArray<{ id: string }>): CatalogueSlot[] =>
    list.map(({ id }) => ({ id, when: { flag: wornFlag(id) } }));

const catalogue: Catalogue = {
    items: [
        ...items(DES_RINGS, 'rings'),
        ...items(DES_KEYS, 'keys'),
        ...WEAPONS.map(item => ({ ...item, category: 'weapons' })),
        ...AMMO.map(item => ({ ...item, category: 'ammo', count: countCounter(item.id) })),
        ...ARMOUR.map(item => ({ ...item, category: 'armour' })),
        ...CONSUMABLES.map(item => ({ ...item, category: 'consumables', count: countCounter(item.id) })),
        ...MATERIALS.map(item => ({ ...item, category: 'materials', count: countCounter(item.id) })),
    ],
    counters: [
        { id: 'souls', label: 'Souls' },
        { id: 'soulLevel', label: 'Soul Level' },
        { id: 'hp', label: 'HP', role: 'health', max: 'hpMax' },
        { id: 'hpMax', label: 'Max HP' },
        { id: 'mp', label: 'MP', role: 'magic', max: 'mpMax' },
        { id: 'mpMax', label: 'Max MP' },
        /* a quantity held, as HP is, not a count toward a whole (design rule 12) */
        { id: 'stamina', label: 'Stamina', max: 'staminaMax', amount: true },
        { id: 'staminaMax', label: 'Max Stamina' },
        { id: 'vitality', label: 'Vitality' },
        { id: 'intelligence', label: 'Intelligence' },
        { id: 'endurance', label: 'Endurance' },
        { id: 'strength', label: 'Strength' },
        { id: 'dexterity', label: 'Dexterity' },
        { id: 'magic', label: 'Magic' },
        { id: 'faith', label: 'Faith' },
        { id: 'luck', label: 'Luck' },
        ...TENDENCY_WORLDS.map(({ counter, name }) => ({ id: counter, label: name, display: TENDENCY_WORDS, amount: true as const })),
        /* how many of each consumable, material and ammunition is carried: its slot's ×N */
        ...COUNTED.map(({ id, label }) => ({ id: countCounter(id), label, amount: true as const })),
    ],
    flagSets: [...TREASURE_SETS],
    counterRow: [
        { kind: 'count', counter: 'soulLevel', label: 'Soul Level' },
        { kind: 'count', counter: 'souls', label: 'Souls' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'character',
            title: 'Character',
            counters: ['soulLevel', 'souls', 'hp', 'mp', 'stamina'],
        },
        {
            kind: 'counters',
            id: 'stats',
            title: 'Stats',
            counters: ['vitality', 'intelligence', 'endurance', 'strength', 'dexterity', 'magic', 'faith', 'luck'],
        },
        /* as the pause menu's page of that name: nothing at the title, where no save is loaded */
        { kind: 'counters', id: 'world-tendency', title: 'World Tendency', counters: TENDENCY_WORLDS.map(w => w.counter), hideMissing: true },
        { kind: 'slotGrid', id: 'in-hand', title: 'In Hand', columns: 4, slots: wornSlots([...WEAPONS, ...AMMO]) },
        { kind: 'slotGrid', id: 'armour-worn', title: 'Armour Worn', columns: 4, slots: wornSlots(ARMOUR) },
        {
            /* a ring is drawn here only while one of the two ring slots holds it */
            kind: 'slotGrid',
            id: 'rings-worn',
            title: 'Rings Worn',
            columns: 2,
            slots: DES_RINGS.map(([, id]) => ({ id, when: { flag: wornFlag(id) } })),
        },
        /* the inventory's tabs, in the game's order */
        { kind: 'slotGrid', id: 'consumables', title: 'Consumables', columns: 4, slots: carriedSlots(CONSUMABLES) },
        { kind: 'slotGrid', id: 'materials', title: 'Upgrade Materials', columns: 4, slots: carriedSlots(MATERIALS) },
        { kind: 'slotGrid', id: 'keys', title: 'Key Items', columns: 4, slots: ids(DES_KEYS) },
        { kind: 'slotGrid', id: 'weapons', title: 'Weapons', columns: 4, slots: carriedSlots(WEAPONS) },
        { kind: 'slotGrid', id: 'ammo', title: 'Ammunition', columns: 4, slots: carriedSlots(AMMO) },
        { kind: 'slotGrid', id: 'armour', title: 'Armour', columns: 4, slots: carriedSlots(ARMOUR) },
        { kind: 'slotGrid', id: 'rings', title: 'Rings', columns: 4, slots: ids(DES_RINGS) },
    ],
    missions: [],
    collectibles: [],
    /* the manual: backstory, the story so far, characters, how to play and the demons (manual.ts) */
    reference: DES_MANUAL,
    chips: [],
    pinRules: [],
    pinCategories: [
        { id: PIN_CATEGORIES.treasures, label: 'Treasures', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.archstones, label: 'Archstones', shownByDefault: true, icon: 'exit' },
    ],
};

/* the rings worn, by name (a ring the catalogue lacks by its id), once the state reads them:
 * without the equipment the flags aren't there */
const RING_FLAGS = new Set(DES_RINGS.map(([, id]) => wornFlag(id)));
const isRingFlag = (k: string) => RING_FLAGS.has(k) || k.startsWith(WORN_UNNAMED);

function ringsWorn(state: GameState): string[] {
    const read = Object.keys(state.flags).filter(k => k.startsWith('worn-') && isRingFlag(k));
    if (read.length === 0) return [];
    const worn = [
        ...DES_RINGS.filter(([, id]) => state.flags[wornFlag(id)]).map(([, , name]) => name),
        ...read.filter(k => k.startsWith(WORN_UNNAMED) && state.flags[k]).map(k => `ring #${k.slice(WORN_UNNAMED.length)}`),
    ];
    return [worn.length > 0 ? `Wearing ${worn.join(' and ')}` : 'Wearing no ring'];
}

/* the weapons and ammunition in hand, and the armour worn, by name (one the catalogue lacks by its
 * id), once the state reads them: without the worn group the flags aren't there */
function gearWorn(state: GameState): string[] {
    const worn = (list: ReadonlyArray<{ id: string; label: string }>, unnamed: string, noun: string) => [
        ...list.filter(({ id }) => state.flags[wornFlag(id)]).map(({ label }) => label),
        ...Object.keys(state.flags)
            .filter(k => k.startsWith(unnamed) && state.flags[k])
            .map(k => `${noun} #${k.slice(unnamed.length)}`),
    ];
    if (!state.flags[WORN_READ]) return [];
    const hands = worn([...WEAPONS, ...AMMO], WORN_UNNAMED_WEAPON, 'weapon');
    const armour = worn(ARMOUR, WORN_UNNAMED_ARMOUR, 'armour');
    return [
        hands.length > 0 ? `In hand: ${hands.join(', ')}` : 'Nothing in hand',
        armour.length > 0 ? `Armour: ${armour.join(', ')}` : 'No armour',
    ];
}

/* the worlds' tendencies, once the state has them */
function worldTendencies(c: Readonly<Record<string, number>>): string[] {
    const words = new Map<string, string>(Object.entries(TENDENCY_WORDS));
    const read = TENDENCY_WORLDS.flatMap(({ counter, name }) => (c[counter] === undefined ? [] : [`${name} ${words.get(String(c[counter])) ?? c[counter]}`]));
    return read.length > 0 ? [`World Tendency: ${read.join(', ')}`] : [];
}

/** Where the player is, for the AI: the place, then what the state holds. */
function describeState(state: GameState): string[] {
    const c = state.counters ?? {};
    const place = DES_PLACES.get(state.locationId);
    /* every id the source reports is a place's: a miss is a bug */
    if (!place) throw new Error(`demons-souls: no place ${state.locationId}`);
    return [
        state.phase === 'title' ? 'At the title screen' : `In ${place.name}`,
        ...(state.phase === 'cutscene' ? ['A cutscene is playing'] : []),
        ...(state.phase === 'loading' ? ['Another area is loading'] : []),
        ...(c['soulLevel'] !== undefined ? [`Soul level ${c['soulLevel']}`] : []),
        ...(c['souls'] !== undefined ? [`${c['souls']} souls`] : []),
        ...(c['hp'] !== undefined && c['hpMax'] !== undefined ? [`${c['hp']}/${c['hpMax']} HP`] : []),
        ...worldTendencies(c),
        ...gearWorn(state),
        ...ringsWorn(state),
    ];
}

export const desPack: GamePack = {
    id: DES_GAME_ID,
    title: "Demon's Souls",
    /* a unit is taken as a metre, judged by the character's height and pace in runs des06 and des08 */
    world: { unitsPerMeter: 1 },
    /* seeds from the title and the Nexus: the black, the souls' pale gold, the stone's greys */
    theme: themeFromSeeds({ base: '#0e0d0c', accent: '#d9b56a', page: ['#d8d2c4', '#8f877a'] }),
    catalogue,
    describeState,
};
