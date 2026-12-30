import type { Condition } from '@mabelguide/sdk';
import { flagSetIn, type FlagsRead } from './fights.js';
import { knownFlag, story, storyFlag } from './known.js';
import type { PersonId } from './people.js';

/*
 * How far the story and the people's errands have got, for Missions: event flags the disc's own scripts set, numbers
 * only, checked by scripts.test.ts with DES_SCRIPTS set. Most belong to one world, whose flags the game keeps in a bank of
 * its own while the player is elsewhere, so each is read whichever world is loaded.
 */

const [NEXUS, PALACE, SHRINE, LATRIA, STONEFANG] = [1, 2, 3, 4, 6];

interface Told {
    readonly world: number;
    readonly flags: readonly number[];
}
interface Mark {
    /** any flag of these set says so */
    readonly any: readonly Told[];
    /** or all of the first set with the second clear */
    readonly or?: { readonly world: number; readonly set: readonly number[]; readonly clear: number };
    /** a person's state says it only until the next, their death: once read, it stands for as long as the save is played */
    readonly stands?: true;
}
const mark = (world: number, flags: readonly number[]): Mark => ({ any: [{ world, flags }] });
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
    /** whoever brings Latria's first demon back each time it falls is dead */
    reviverDead: mark(LATRIA, [390]),
    /* those chanting at each of Latria's small towers are dead, and the chain they kept is gone; the last to go drops the heart */
    firstChain: mark(LATRIA, [540]),
    secondChain: mark(LATRIA, [541]),
    mausoleum: mark(PALACE, [211]),
    /* Ostrava in each part of the palace: helped, once he is in any later state. 16005 (hiding in part 2) is no exception: the
     * scripts bring it only after his thanks. One he takes in the Nexus says only that the first part is behind him. His thanks for the
     * first part (10501), what becomes of him in the last (1700, 1702) and the key given (11790) are flags of their own, which his death leaves */
    ostrava1: { ...mark(PALACE, [10501, 11790, 1700, 1702, 16001, 16002, ...run(16005, 16018)]), stands: true },
    ostrava2: { ...mark(PALACE, [11790, 1700, 1702, 16006, 16007, ...run(16009, 16017)]), stands: true },
    ostrava3: { ...mark(PALACE, [11790, 1700, 1702, 16012, 16013, 16016, 16017]), stands: true },
    ostravaDead: mark(PALACE, [16004]),
    /* out of his cell, or past it; hostile or dead in part 4 or in the Nexus, where only a free man goes */
    biorrFree: { any: [{ world: PALACE, flags: [1711, 1712, 16061, 16062, ...run(16065, 16077)] }, { world: NEXUS, flags: [241] }], stands: true },
    biorrDead: mark(PALACE, [16064]),
    bligeFree: mark(SHRINE, [639, 16051, 16052, 16055]),
    bligeDead: mark(SHRINE, [16054]),
    frekeAgreed: mark(LATRIA, [170]),
    frekeDead: mark(LATRIA, [172]),
    /* the phantom by him beaten, then his thanks: he gives them unasked with the door open too, unless he was struck. Dead in the
     * Nexus, he had got there */
    urbainSafe: mark(SHRINE, [1250]),
    urbainThanks: { any: [{ world: SHRINE, flags: [1157] }, { world: NEXUS, flags: [271] }], or: { world: SHRINE, set: [1250, 1064], clear: 1158 }, stands: true },
    urbainDead: mark(SHRINE, [1159]),
    /* struck down in the Nexus, so freed before that */
    yuriaKilled: mark(NEXUS, [261]),
    /* the duel stopped, whatever the player does after */
    doranYields: mark(PALACE, [330, 16281]),
    doranDead: mark(PALACE, [16283]),
    /* the ring given. Once the player has left him, the game puts him down as dead too (16372): only 156 is a death */
    rydellFree: mark(LATRIA, [154, 16373]),
    rydellDead: mark(LATRIA, [156]),
} as const satisfies Record<string, Mark>;
export type StoryMark = keyof typeof STORY_MARKS;

/** The Nexus sets one of these for each person not in it, every time it loads: clear, once it has been reached, they are there. */
export const NOT_IN_NEXUS = { freke: 224, yuria: 263, urbain: 273 } as const satisfies Partial<Record<PersonId, number>>;
type Newcomer = keyof typeof NOT_IN_NEXUS;

const cameFlag = (who: Newcomer): string => `in-nexus-${who}`;

export { story };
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
    const holds = ({ any, or }: Mark): boolean =>
        any.some(({ world, flags }) => flags.some(flag => flagSetIn(world, read, flag))) ||
        (or !== undefined && or.set.every(flag => flagSetIn(or.world, read, flag)) && !flagSetIn(or.world, read, or.clear));
    const reached = holds(STORY_MARKS.nexus);
    return Object.fromEntries([
        ...MARK_IDS.map(id => [storyFlag(id), holds(STORY_MARKS[id])] as const),
        ...NEWCOMERS.map(who => [cameFlag(who), reached && !flagSetIn(NEXUS, read, NOT_IN_NEXUS[who])] as const),
    ]);
}

/** A read's marks, with those that stand once read (Mark) kept from the reads before it of the same save. */
export function standing(before: Readonly<Record<string, boolean>> | null, now: Record<string, boolean>): Record<string, boolean> {
    const kept = MARK_IDS.filter(id => 'stands' in STORY_MARKS[id] && before?.[storyFlag(id)] === true);
    return { ...now, ...Object.fromEntries(kept.map(id => [storyFlag(id), true])) };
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
