import { themeFromSeeds, type Catalogue, type GamePack, type GameState } from '@mabelguide/sdk';
import type { CatalogueSlot } from '@mabelguide/sdk';
import { CHIPS } from './chips.js';
import { describeSave } from './facts.js';
import { ENEMIES_ASSET, ENEMY_FILTERS } from './enemies.js';
import { DES_AMMO, DES_ARMOUR, DES_CONSUMABLES, DES_MATERIALS, DES_WEAPONS, type DesGear } from './gear.js';
import { DES_KEYS, DES_RINGS, type DesItem } from './items.js';
import { DES_MANUAL, DES_MANUAL_PAGES, ENEMIES_SECTION_ID } from './manual.js';
import { PIN_CATEGORIES } from './pin-categories.js';
import { missions } from './quests.js';
import { walkthrough } from './walkthrough.js';
import { DES_PLACES } from './places.js';
import {
    DES_GAME_ID,
    TENDENCY_WORDS,
    TENDENCY_WORLDS,
    ammoItemId,
    armourItemId,
    consumableItemId,
    countCounter,
    materialItemId,
    weaponItemId,
} from './source.js';
import { TREASURE_SETS } from './treasures.js';
import { WAY_SETS } from './ways.js';
import { ARMOUR_WORN, HANDS, RINGS_WORN, WORN_COUNTERS, WORN_LAYOUTS, wornNames } from './worn.js';

const items = (list: readonly DesItem[], category: string) =>
    list.map(([, id, label]) => ({ id, label, category }));
const ids = (list: readonly DesItem[]) => list.map(([, id]) => ({ id }));

/* the weapons, ammunition, armour and goods by catalogue id, with their names */
const named = (list: readonly DesGear[], itemId: (id: number) => string) =>
    list.map(([id, label]) => ({ id: itemId(id), label }));
const WEAPONS = named(DES_WEAPONS, weaponItemId);
const AMMO = named(DES_AMMO, ammoItemId);
const ARMOUR = named(DES_ARMOUR, armourItemId);
const CONSUMABLES = named(DES_CONSUMABLES, consumableItemId);
const MATERIALS = named(DES_MATERIALS, materialItemId);
const COUNTED = [...AMMO, ...CONSUMABLES, ...MATERIALS];

/* A grid draws only what's carried: a slot for each of some 1,800 items would otherwise fill the panel with what the
 * player doesn't have, by name. One condition a slot, since the app parses the whole catalogue when it opens the
 * pack; every state lists what's carried, nothing at the title (source.ts), so no slot is left unknown and drawn. */
const carriedSlots = (list: ReadonlyArray<{ id: string }>): CatalogueSlot[] =>
    list.map(({ id }) => ({ id, when: { has: id } }));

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
        /* the level bar's (`levelProgress`); no cost once every stat is at its most: no level is left to buy */
        { id: 'expToNext', label: 'Souls to next level', amount: true },
        { id: 'expStep', label: 'Next level costs', amount: true },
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
        ...WORN_COUNTERS,
        /* how many of each consumable, material and ammunition is carried: its slot's ×N */
        ...COUNTED.map(({ id, label }) => ({ id: countCounter(id), label, amount: true as const })),
    ],
    flagSets: [...TREASURE_SETS, ...WAY_SETS],
    counterRow: [
        { kind: 'count', counter: 'soulLevel', label: 'Soul Level' },
        { kind: 'count', counter: 'souls', label: 'Souls' },
    ],
    levelProgress: { toNext: 'expToNext', step: 'expStep', level: 'soulLevel' },
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'character',
            title: 'Character',
            /* the soul level and the souls head the page (counterRow), and the level bar beside HP says what is still to find */
            counters: ['hp', 'mp', 'stamina', 'expStep'],
        },
        {
            kind: 'counters',
            id: 'stats',
            title: 'Stats',
            counters: ['vitality', 'intelligence', 'endurance', 'strength', 'dexterity', 'magic', 'faith', 'luck'],
        },
        /* as the pause menu's page of that name: nothing at the title, where no save is loaded */
        { kind: 'counters', id: 'world-tendency', title: 'World Tendency', counters: TENDENCY_WORLDS.map(w => w.counter), hideMissing: true },
        ...WORN_LAYOUTS,
        /* the inventory's tabs, in the game's order */
        { kind: 'slotGrid', id: 'consumables', title: 'Consumables', columns: 4, slots: carriedSlots(CONSUMABLES) },
        { kind: 'slotGrid', id: 'materials', title: 'Upgrade Materials', columns: 4, slots: carriedSlots(MATERIALS) },
        { kind: 'slotGrid', id: 'keys', title: 'Key Items', columns: 4, slots: carriedSlots(ids(DES_KEYS)) },
        { kind: 'slotGrid', id: 'weapons', title: 'Weapons', columns: 4, slots: carriedSlots(WEAPONS) },
        { kind: 'slotGrid', id: 'ammo', title: 'Ammunition', columns: 4, slots: carriedSlots(AMMO) },
        { kind: 'slotGrid', id: 'armour', title: 'Armour', columns: 4, slots: carriedSlots(ARMOUR) },
        { kind: 'slotGrid', id: 'rings', title: 'Rings', columns: 4, slots: carriedSlots(ids(DES_RINGS)) },
    ],
    walkthrough,
    missions,
    collectibles: [],
    /* the manual, and which page each of its sections is on (manual.ts) */
    reference: DES_MANUAL,
    manual: DES_MANUAL_PAGES,
    /* every kind the map files place, from the disc's own tables (tools/enemies.ts), named once met */
    actorNotes: {
        file: `notes/${ENEMIES_ASSET}.json`,
        reference: {
            id: ENEMIES_SECTION_ID,
            title: 'Enemies',
            intro: 'Each is named once you have met it, or beaten the demon of a part it lives in; a great demon once its fight has begun. HP is for a first game with the world tendency neutral.',
            filters: ENEMY_FILTERS,
        },
    },
    chips: CHIPS,
    pinRules: [],
    pinCategories: [
        { id: PIN_CATEGORIES.treasures, label: 'Treasures', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
        { id: PIN_CATEGORIES.archstones, label: 'Archstones', shownByDefault: true, icon: 'exit' },
        { id: PIN_CATEGORIES.doors, label: 'Doors', shownByDefault: true, icon: 'door' },
        { id: PIN_CATEGORIES.fog, label: 'Fog Gates', shownByDefault: true, icon: 'powerup' },
        { id: PIN_CATEGORIES.levers, label: 'Levers', shownByDefault: true, icon: 'switch', doneWord: 'Activated' },
        { id: PIN_CATEGORIES.climbs, label: 'Lifts & Ladders', shownByDefault: true, icon: 'ammo' },
        { id: PIN_CATEGORIES.people, label: 'People', shownByDefault: true, icon: 'npc' },
    ],
};

/* what's in hand and worn, by name, once the state reads it */
function gearWorn(state: GameState): string[] {
    const line = (kind: typeof HANDS, none: string, some: (held: Array<{ slot: string; name: string }>) => string) => {
        const held = wornNames(kind, state);
        if (held === undefined) return [];
        return [held.length > 0 ? some(held) : none];
    };
    return [
        ...line(HANDS, 'Nothing in hand', held => `In hand: ${held.map(h => `${h.name} (${h.slot})`).join(', ')}`),
        ...line(ARMOUR_WORN, 'No armour', held => `Armour: ${held.map(h => h.name).join(', ')}`),
        ...line(RINGS_WORN, 'Wearing no ring', held => `Wearing ${held.map(h => h.name).join(' and ')}`),
    ];
}

/* the worlds' tendencies, once the state has them */
function worldTendencies(c: Readonly<Record<string, number>>): string[] {
    const words = new Map<string, string>(Object.entries(TENDENCY_WORDS));
    const read = TENDENCY_WORLDS.flatMap(({ counter, name }) => (c[counter] === undefined ? [] : [`${name} ${words.get(String(c[counter])) ?? c[counter]}`]));
    return read.length > 0 ? [`World Tendency: ${read.join(', ')}`] : [];
}

/* how far off the next level is, once the state has it */
function nextLevel(c: Readonly<Record<string, number>>): string[] {
    const [left, cost] = [c['expToNext'], c['expStep']];
    if (left === undefined) return cost === undefined ? [] : [`The next soul level costs ${cost} souls`];
    if (cost === undefined) return ['Every stat is at its most: no soul level is left to buy'];
    return [`The next soul level costs ${cost} souls${left > 0 ? `, ${left} more than held` : ', already held'}`];
}

/** Where the player is, for the AI: the place, what the state holds, then how far the save has got (facts.ts). */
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
        ...nextLevel(c),
        ...(c['hp'] !== undefined && c['hpMax'] !== undefined ? [`${c['hp']}/${c['hpMax']} HP`] : []),
        ...worldTendencies(c),
        ...gearWorn(state),
        ...describeSave(state, catalogue),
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
