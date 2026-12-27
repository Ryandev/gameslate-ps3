import type { Condition, ReferenceEntry, ReferenceSection } from '@gameslate/sdk';
import {
    DES_BACKSTORY,
    DES_BOSS_TEXT,
    DES_HOW_TO_PLAY,
    DES_PEOPLE,
    DES_STORY,
    type DesBoss,
    type DesPerson,
    type DesStoryStage,
} from './manual-text.js';
import { known } from './known.js';
import { demonPictureId, PERSON_PICTURES, personPictureId } from './ref-pictures.js';

/*
 * The Ref page read like a game's manual (the maintainer, 2026-12-21: "think of [the Ref page] a
 * little like the manuals that used to come with some games"): the backstory, the story so far,
 * the characters, how to play and the demons. The text is manual-text.ts; this file says when each
 * entry is safe to show.
 *
 * The opening, the Nexus and its first residents are told from the start. Every later part
 * and the people first met in it wait on a demon beaten: the palace's part on its first demon, each
 * other world's part on that world's first; and each demon waits on its own fight begun. The source reads each demon beaten from
 * the event flag its death sets (addresses.ts, DEMON_FLAG), and its fight begun from another (fights.ts); with those
 * reads off (the title, or the `demons` group left out) each such entry reads unknown, a "?" with a Reveal. Its picture (ref-pictures.ts) waits with
 * it: the app draws none on a "?".
 */

/** The demons the manual names, in the order of their worlds and parts. Two are left out
 * on purpose: their names would give too much away. */
export const DES_BOSSES: readonly DesBoss[] = [
    'phalanx',
    'tower-knight',
    'penetrator',
    'armor-spider',
    'flamelurker',
    'dragon-god',
    'fools-idol',
    'maneater',
    'old-monk',
    'adjudicator',
    'old-hero',
    'storm-king',
    'leechmonger',
    'dirty-colossus',
    'maiden-astraea',
];

/** The flag a demon beaten sets in the state (source.ts reads it from the game's event flags). */
export const beatenFlag = (boss: DesBoss) => `beaten-${boss}`;
const beaten = (boss: DesBoss): Condition => ({ flag: beatenFlag(boss) });

/** The flag a demon's fight begun sets in the state (source.ts reads it, fights.ts says from what). */
export const foughtFlag = (boss: DesBoss) => `met-${boss}`;
/** When a demon may be named, here and in the list of enemies alike: the game has shown it, or let the player in to it. */
export const demonNamed = (boss: DesBoss): Condition => ({ any: [{ flag: foughtFlag(boss) }, beaten(boss)] });

/** The story's parts, in the order the sources tell them (each stands alone: the four worlds past
 * the palace's first demon open in any order). */
export const DES_STORY_ORDER: readonly DesStoryStage[] = ['fog', 'palace', 'stonefang', 'latria', 'shrine', 'valley'];

/** When each part of the story is safe to tell: the opening from the start, each other part once
 * the first demon of its world is beaten. */
export const DES_STORY_REACH: Readonly<Record<DesStoryStage, Condition | undefined>> = {
    fog: undefined,
    palace: beaten('phalanx'),
    stonefang: beaten('armor-spider'),
    latria: beaten('fools-idol'),
    shrine: beaten('adjudicator'),
    valley: beaten('leechmonger'),
};

const reachOf = (stage: DesStoryStage): Condition | undefined => DES_STORY_REACH[stage];

/** These two have an errand too: told of as their world is, or once met, in Ref and in Missions alike. */
export const PERSON_TOLD = {
    freke: { any: [known('freke'), beaten('fools-idol')] },
    urbain: { any: [known('urbain'), beaten('adjudicator')] },
} as const satisfies Partial<Record<DesPerson['id'], Condition>>;
const isTold = (id: string): id is keyof typeof PERSON_TOLD => id in PERSON_TOLD;

const withReveal = (c: Condition | undefined) => (c ? { revealWhen: c } : {});

export const DES_STORY_SECTION_ID = 'story_so_far';
export const storyEntryId = (stage: DesStoryStage) => `story_${stage}`;
export const personEntryId = (p: Pick<DesPerson, 'id'>) => `person_${p.id}`;
export const bossEntryId = (boss: DesBoss) => `demon_${boss}`;

function personEntry(p: DesPerson): ReferenceEntry {
    return {
        id: personEntryId(p),
        title: p.title,
        summary: p.summary,
        where: p.where,
        ...(p.notes ? { notes: [...p.notes] } : {}),
        ...(PERSON_PICTURES[p.id] ? { icon: personPictureId(p.id) } : {}),
        ...withReveal(isTold(p.id) ? PERSON_TOLD[p.id] : reachOf(p.metIn)),
    };
}

function bossEntry(boss: DesBoss): ReferenceEntry {
    const t = DES_BOSS_TEXT[boss];
    return {
        id: bossEntryId(boss),
        title: t.title,
        summary: t.summary,
        where: t.where,
        ...(t.notes ? { notes: [...t.notes] } : {}),
        icon: demonPictureId(boss),
        revealWhen: demonNamed(boss),
    };
}

/** The manual's sections, in the order a manual reads. */
export function manualSections(): ReferenceSection[] {
    return [
        {
            id: 'backstory',
            title: 'Backstory',
            entries: DES_BACKSTORY.map(b => ({ id: `backstory_${b.id}`, title: b.title, summary: b.summary, notes: [...b.notes] })),
        },
        {
            id: DES_STORY_SECTION_ID,
            title: 'The Story So Far',
            intro: 'Each part opens once the first demon of its world is beaten.',
            entries: DES_STORY_ORDER.map(stage => {
                const t = DES_STORY[stage];
                return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], ...withReveal(reachOf(stage)) };
            }),
        },
        {
            id: 'people',
            title: 'Characters',
            intro: 'The Nexus’s first residents are named from the start; the rest once the story reaches where they are met.',
            entries: DES_PEOPLE.map(personEntry),
        },
        {
            id: 'how_to_play',
            title: 'How to Play',
            pad: 'ps',
            intro: 'The PlayStation 3 controller and the rules of the land, all from the start.',
            entries: DES_HOW_TO_PLAY.map(h => ({
                id: `how_${h.id}`,
                title: h.title,
                ...(h.summary ? { summary: h.summary } : {}),
                ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
                ...(h.notes ? { notes: [...h.notes] } : {}),
            })),
        },
        { id: 'demons', title: 'Demons', intro: 'Each is named once its fight has begun.', entries: DES_BOSSES.map(bossEntry) },
    ];
}

export const DES_MANUAL: ReferenceSection[] = manualSections();
