import { themeFromSeeds, type Catalogue, type GamePack, type GameState } from '@gameslate/sdk';
import { DES_KEYS, DES_RINGS, type DesItem } from './items.js';
import { DES_PLACES } from './places.js';
import { DES_GAME_ID, WORN_UNNAMED, wornFlag } from './source.js';

const items = (list: readonly DesItem[], category: string) =>
    list.map(([, id, label]) => ({ id, label, category }));
const ids = (list: readonly DesItem[]) => list.map(([, id]) => id);

const catalogue: Catalogue = {
    items: [...items(DES_RINGS, 'rings'), ...items(DES_KEYS, 'keys')],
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
    ],
    flagSets: [],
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
        {
            /* a ring is drawn here only while one of the two ring slots holds it */
            kind: 'slotGrid',
            id: 'rings-worn',
            title: 'Rings Worn',
            columns: 2,
            slots: DES_RINGS.map(([, id]) => ({ id, when: { flag: wornFlag(id) } })),
        },
        { kind: 'slotGrid', id: 'rings', title: 'Rings', columns: 4, slots: ids(DES_RINGS) },
        { kind: 'slotGrid', id: 'keys', title: 'Key Items', columns: 4, slots: ids(DES_KEYS) },
    ],
    missions: [],
    collectibles: [],
    reference: [],
    chips: [],
    pinRules: [],
};

/* the rings worn, by name (a ring the catalogue lacks by its id), once the state reads them:
 * without the equipment the flags aren't there */
function ringsWorn(state: GameState): string[] {
    const read = Object.keys(state.flags).filter(k => k.startsWith('worn-'));
    if (read.length === 0) return [];
    const worn = [
        ...DES_RINGS.filter(([, id]) => state.flags[wornFlag(id)]).map(([, , name]) => name),
        ...read.filter(k => k.startsWith(WORN_UNNAMED) && state.flags[k]).map(k => `ring #${k.slice(WORN_UNNAMED.length)}`),
    ];
    return [worn.length > 0 ? `Wearing ${worn.join(' and ')}` : 'Wearing no ring'];
}

/** Where the player is, for the AI: the place, then what the state holds. */
function describeState(state: GameState): string[] {
    const c = state.counters ?? {};
    const place = DES_PLACES.get(state.locationId);
    /* every id the source reports is a place's: a miss is a bug */
    if (!place) throw new Error(`demons-souls: no place ${state.locationId}`);
    return [
        state.phase === 'title' ? 'At the title screen' : `In ${place.name}`,
        ...(c['soulLevel'] !== undefined ? [`Soul level ${c['soulLevel']}`] : []),
        ...(c['souls'] !== undefined ? [`${c['souls']} souls`] : []),
        ...(c['hp'] !== undefined && c['hpMax'] !== undefined ? [`${c['hp']}/${c['hpMax']} HP`] : []),
        ...ringsWorn(state),
    ];
}

export const desPack: GamePack = {
    id: DES_GAME_ID,
    title: "Demon's Souls",
    /* not measured: no map or position yet (README, Limitations) */
    world: { unitsPerMeter: 1 },
    /* seeds from the title and the Nexus: the black, the souls' pale gold, the stone's greys */
    theme: themeFromSeeds({ base: '#0e0d0c', accent: '#d9b56a', page: ['#d8d2c4', '#8f877a'] }),
    catalogue,
    describeState,
};
