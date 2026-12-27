import type { Condition } from '@gameslate/sdk';
import { flagSetIn, type FlagsRead } from './fights.js';
import { knownFlag } from './known.js';
import type { PersonId } from './people.js';

/*
 * How far the story and the people's errands have got, for Missions: event flags the disc's own scripts set, numbers
 * only, checked by scripts.test.ts with DES_SCRIPTS set. Most belong to one world, whose flags the game keeps in a bank of
 * its own while the player is elsewhere, so each is read whichever world is loaded.
 */

const [NEXUS, PALACE, SHRINE, LATRIA, STONEFANG] = [1, 2, 3, 4, 6];

interface Mark {
    readonly world: number;
    /** any of these set says so */
    readonly any: readonly number[];
}
const mark = (world: number, any: readonly number[]): Mark => ({ world, any });
/* a person's state is one flag of a run of them, the others clear: the rest of the run is every state after it */
const run = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const STORY_MARKS = {
    /** the Nexus was reached: its first scene has played */
    nexus: mark(NEXUS, [30]),
    /** the other four archstones are open: the Monumental was heard out */
    archstones: mark(NEXUS, [8030]),
    /** the palace's last demon, whom the app doesn't name, is beaten */
    palaceEnd: mark(PALACE, [4480]),
    /** the way below the Nexus was taken, or what waits there is over */
    below: mark(NEXUS, [40, 70]),
    /* the ways that have to be opened, each the flag its own pin goes by (ways.ts) */
    mainGate: mark(PALACE, [0]),
    bigGate: mark(PALACE, [1040]),
    tunnelGate: mark(STONEFANG, [0]),
    magma: mark(STONEFANG, [20]),
    arrowMachine: mark(LATRIA, [352]),
    mausoleum: mark(PALACE, [211]),
    /* Ostrava in each part of the palace: helped, once he is in any later state. One he takes in the Nexus says only
     * that the first part is behind him */
    ostrava1: mark(PALACE, [16001, 16002, ...run(16005, 16018)]),
    ostrava2: mark(PALACE, [16006, 16007, ...run(16009, 16017)]),
    ostrava3: mark(PALACE, [16012, 16013, 16016, 16017]),
    ostravaDead: mark(PALACE, [16004]),
    /* out of his cell, or past it */
    biorrFree: mark(PALACE, [16061, 16062, ...run(16065, 16077)]),
    biorrDead: mark(PALACE, [16064]),
    bligeFree: mark(SHRINE, [639, 16051, 16052, 16055]),
    bligeDead: mark(SHRINE, [16054]),
    frekeAgreed: mark(LATRIA, [170]),
    frekeDead: mark(LATRIA, [172]),
    /* the phantom by him beaten, then his thanks */
    urbainSafe: mark(SHRINE, [1250]),
    urbainThanks: mark(SHRINE, [1157]),
    urbainDead: mark(SHRINE, [1159]),
    /* struck down in the Nexus, so freed before that */
    yuriaKilled: mark(NEXUS, [261]),
    doranYields: mark(PALACE, [16281]),
    doranDead: mark(PALACE, [16283]),
    rydellFree: mark(LATRIA, [16373]),
    rydellDead: mark(LATRIA, [16372]),
} as const satisfies Record<string, Mark>;
export type StoryMark = keyof typeof STORY_MARKS;

/** The Nexus sets one of these for each person not in it, every time it loads: clear, once it has been reached, they are there. */
export const NOT_IN_NEXUS = { freke: 224, yuria: 263, urbain: 273 } as const satisfies Partial<Record<PersonId, number>>;
type Newcomer = keyof typeof NOT_IN_NEXUS;

const storyFlag = (id: StoryMark): string => `story-${id}`;
const cameFlag = (who: Newcomer): string => `in-nexus-${who}`;

export const story = (id: StoryMark): Condition => ({ flag: storyFlag(id) });
export const cameToNexus = (who: Newcomer): Condition => ({ flag: cameFlag(who) });

const BEGUN = {
    ostrava: ['ostrava1', 'ostravaDead'],
    biorr: ['biorrFree', 'biorrDead'],
    blige: ['bligeFree', 'bligeDead'],
    freke: ['frekeAgreed', 'frekeDead'],
    urbain: ['urbainSafe', 'urbainThanks', 'urbainDead'],
    yuria: ['yuriaKilled'],
    doran: ['mausoleum', 'doranYields', 'doranDead'],
    rydell: ['rydellFree', 'rydellDead'],
} as const satisfies Partial<Record<PersonId, readonly StoryMark[]>>;
export type ErrandPerson = keyof typeof BEGUN;

const MARK_IDS = Object.keys(STORY_MARKS).filter((id): id is StoryMark => id in STORY_MARKS);
const NEWCOMERS = Object.keys(NOT_IN_NEXUS).filter((id): id is Newcomer => id in NOT_IN_NEXUS);
const ERRANDS = Object.keys(BEGUN).filter((id): id is ErrandPerson => id in BEGUN);

/** Every mark and everyone's coming to the Nexus, as the flags of one settled read say. */
export function storyFlags(read: FlagsRead): Record<string, boolean> {
    const holds = ({ world, any }: Mark): boolean => any.some(flag => flagSetIn(world, read, flag));
    const reached = holds(STORY_MARKS.nexus);
    return Object.fromEntries([
        ...MARK_IDS.map(id => [storyFlag(id), holds(STORY_MARKS[id])] as const),
        ...NEWCOMERS.map(who => [cameFlag(who), reached && !flagSetIn(NEXUS, read, NOT_IN_NEXUS[who])] as const),
    ]);
}

/** Who may be named, of the people with an errand: `told` is storyFlags', null while it isn't read. */
export function knownFlags(told: Readonly<Record<string, boolean>> | null, met: ReadonlySet<string>): Record<string, boolean> {
    const marks = (who: ErrandPerson): readonly string[] => [
        ...BEGUN[who].map(storyFlag),
        ...NEWCOMERS.filter(n => n === who).map(cameFlag),
    ];
    return Object.fromEntries(
        ERRANDS.flatMap(who => {
            if (met.has(who)) return [[knownFlag(who), true]];
            return told ? [[knownFlag(who), marks(who).some(flag => told[flag] === true)]] : [];
        }),
    );
}
