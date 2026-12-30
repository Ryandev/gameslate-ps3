import { guardNotNull, type Condition, type MapLandmark } from '@mabelguide/sdk';
import { cameToNexus, story, type ErrandPerson } from './story-marks.js';
import { DES_PEOPLE_NAMES, type PersonId } from './people.js';
import { known } from './known.js';
import { PERSON_TOLD } from './manual.js';
import { NEXUS, NEXUS_STONES } from './nexus.js';
import { DES_BLOCKS } from './places.js';

/*
 * The places on the Map that Missions sends the player to and that are no door, fog gate or lever: where somebody stands, by
 * the number the disc's map files give them. It is apart from Missions' words, so a change of those builds no map again.
 */

export interface PersonPlace {
    readonly pinId: string;
    /** the part, by its area word */
    readonly area: number;
    readonly entity: number;
    readonly person: PersonId;
    /** on the Map only while Next sends the player there; the others by the rules below */
    readonly goal?: true;
    /** when the name may be told; none for the Nexus's first residents, named from the start */
    readonly revealWhen?: Condition;
    /** when nobody is there to go to */
    readonly hiddenWhen?: Condition;
}

const any = (...of: Condition[]): Condition => ({ any: of });
const pinIdOf = (person: PersonId, area: number) => `person-${person}-${area.toString(16)}`;
const goal = (person: PersonId, entity: number): PersonPlace => ({ pinId: pinIdOf(person, NEXUS), area: NEXUS, entity, person, goal: true });
const waits = (person: ErrandPerson, area: number, entity: number, gone: Condition, revealWhen: Condition = known(person)): PersonPlace => ({
    pinId: pinIdOf(person, area),
    area,
    entity,
    person,
    revealWhen,
    hiddenWhen: gone,
});

/** Ostrava's key held. Held by somebody he hasn't met, in a second game say, it names nobody and ends nothing. */
export const OSTRAVAS_KEY: Condition = { all: [known('ostrava'), { has: 'mausoleum-key' }] };
const OSTRAVA_OVER = any(story('ostravaDead'), OSTRAVAS_KEY);
/* one place at a time: each part's once the part before it is behind him */
const ostravaAt = (area: number, entity: number, before: Condition | undefined, helped: Condition): PersonPlace =>
    waits('ostrava', area, entity, before ? any(helped, OSTRAVA_OVER, { not: before }) : any(helped, OSTRAVA_OVER));

export const PLACES = {
    monumental: goal('monumental', 613),
    maiden: goal('maiden', 615),
    ostrava1: ostravaAt(0x02000000, 624, undefined, story('ostrava1')),
    ostrava2: ostravaAt(0x02010000, 620, story('ostrava1'), story('ostrava2')),
    ostrava3: ostravaAt(0x02020000, 621, story('ostrava2'), story('ostrava3')),
    ostrava4: ostravaAt(0x02030000, 626, story('ostrava3'), OSTRAVAS_KEY),
    biorr: waits('biorr', 0x02010000, 622, any(story('biorrFree'), story('biorrDead'))),
    yuria: waits('yuria', 0x02020000, 625, any(cameToNexus('yuria'), story('yuriaKilled'))),
    doran: waits('doran', 0x02000000, 697, any(story('doranYields'), story('doranDead'))),
    blige: waits('blige', 0x03010000, 633, any(story('bligeFree'), story('bligeDead'))),
    urbain: waits('urbain', 0x03020000, 635, any(story('urbainThanks'), cameToNexus('urbain'), story('urbainDead')), PERSON_TOLD.urbain),
    freke: waits('freke', 0x04000000, 640, any(story('frekeAgreed'), cameToNexus('freke'), story('frekeDead')), PERSON_TOLD.freke),
    rydell: waits('rydell', 0x04000000, 646, any(story('rydellFree'), story('rydellDead'))),
} as const satisfies Record<string, PersonPlace>;

export const PERSON_PLACES: readonly PersonPlace[] = Object.values(PLACES);

/** Someone a step sends the player to who is no person of Missions and has no name to tell. */
export interface StepSpot {
    readonly pinId: string;
    readonly area: number;
    readonly entity: number;
    readonly label: string;
}
export const REVIVER: StepSpot = { pinId: 'step-reviver', area: 0x04000000, entity: 500, label: 'Top of the east tower' };
/** One of the four chanting at the top of each small tower of Latria's part 2, whose deaths break its chain. */
export const CHAINS = {
    first: { pinId: 'step-first-chain', area: 0x04010000, entity: 200, label: 'Top of the first small tower' },
    second: { pinId: 'step-second-chain', area: 0x04010000, entity: 210, label: 'Top of the second small tower' },
} as const satisfies Record<string, StepSpot>;
/** On the Map only while Next sends the player there. */
export const STEP_SPOTS: readonly StepSpot[] = [REVIVER, ...Object.values(CHAINS)];

export const nameOf = ({ person }: PersonPlace): string => DES_PEOPLE_NAMES[person];

/** The doors, fog gates and levers a step of the walkthrough leads to, by their part and object: marked while Next is that step. */
const STEP_WAYS: ReadonlyArray<readonly [area: number, object: number]> = [
    [0x08010000, 1272],
    [0x02000000, 1000],
    [0x02000000, 1999],
    [0x02010000, 1998],
    [0x02020000, 1450],
    [0x02020000, 1997],
    [0x02030000, 1996],
    [0x03010000, 1998],
    [0x03020000, 1997],
    [0x03030000, 1996],
    [0x04000000, 1100],
    [0x04000000, 1999],
    [0x04010000, 1998],
    [0x04020000, 1997],
    [0x05000000, 1999],
    [0x05010000, 1998],
    [0x05020000, 1997],
    [0x06000000, 1000],
    [0x06000000, 1004],
    [0x06000000, 1999],
    [0x06010000, 1998],
    [0x06020000, 1993],
];
export const wayPinId = (area: number, key: number | string): string => `way-${area.toString(16)}-${key}`;

/* a person's own is drawn only while Next is it; a way or a stone of the Nexus is on the map all the same */
const GOALS: ReadonlyMap<string, NonNullable<MapLandmark['goal']>> = new Map([
    ...STEP_WAYS.map(([area, object]) => [wayPinId(area, object), { locationId: locationOf(area), pinId: wayPinId(area, object), always: true }] as const),
    ...NEXUS_STONES.map(({ pinId }) => [pinId, { locationId: locationOf(NEXUS), pinId, always: true }] as const),
    ...STEP_SPOTS.map(({ area, pinId }) => [pinId, { locationId: locationOf(area), pinId }] as const),
    ...PERSON_PLACES.filter(p => p.goal).map(p => [p.pinId, { locationId: locationOf(p.area), pinId: p.pinId }] as const),
]);
/** What a pin says of the step that leads to it, if one does. */
export function stepGoal(pinId: string): Pick<MapLandmark, 'goal'> {
    const goal = GOALS.get(pinId);
    return goal ? { goal } : {};
}

/** The place a part's area word names, which its pins are looked up on. */
export function locationOf(area: number): string {
    const block = DES_BLOCKS.find(b => b.area === area);
    guardNotNull(block, `no part ${area.toString(16)}`);
    return block.id;
}
