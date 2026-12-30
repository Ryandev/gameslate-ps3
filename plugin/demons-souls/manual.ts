import { guardNotNull, type Condition, type Manual, type ReferenceEntry, type ReferenceSection } from '@mabelguide/sdk';
import { DES_BOSS_TEXT } from './demon-text.js';
import { DES_RINGS } from './items.js';
import { known, story, visitedAny } from './known.js';
import { DES_BACKSTORY, DES_CONTROLS, DES_HOW_TO_PLAY, DES_STORY, type DesBoss, type DesHowTo, type DesStoryStage } from './manual-text.js';
import { DES_CALLOUTS, DES_SCREEN_PICTURE_ID } from './on-screen-text.js';
import { DES_PEOPLE, type DesPerson } from './people-text.js';
import { demonPictureId, PERSON_PICTURES, personPictureId } from './ref-pictures.js';
import { DES_RING_TEXT } from './ring-text.js';
import type { ErrandPerson } from './story-marks.js';

/*
 * The Ref page read like a game's manual (the maintainer, 2026-12-21: "think of [the Ref page] a
 * little like the manuals that used to come with some games"): the backstory, the story so far,
 * the characters, the controls, how to play, the rings found and the demons. The text is in manual-text.ts and the `-text` files beside it;
 * this file says when each entry is safe to show, and which page it is on (DES_MANUAL_PAGES, #540 in the core).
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
export const DES_STORY_ORDER: readonly DesStoryStage[] = ['fog', 'nexus', 'palace', 'stonefang', 'latria', 'shrine', 'valley'];

/** The save has been to the Nexus, by its own flag or by whatever comes after it: the Tutorial, and how it ends, is behind the player. */
export const OUT_OF_THE_TUTORIAL: Condition = { any: [story('nexus'), visitedAny, beaten('phalanx')] };

/** When each part of the story is safe to tell: the opening from the start, the Nexus once the player has come to it, each other part
 * once the first demon of its world is beaten. */
export const DES_STORY_REACH: Readonly<Record<DesStoryStage, Condition | undefined>> = {
    fog: undefined,
    nexus: OUT_OF_THE_TUTORIAL,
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
/** Told of only as their Side Quest is: once met, or their errand begun. */
const BY_ERRAND: Readonly<Record<string, ErrandPerson>> = { ostrava: 'ostrava', biorr: 'biorr', yuria: 'yuria', blige: 'blige', rydell: 'rydell', doran: 'doran' };

function personTold({ id, metIn }: DesPerson): Condition | undefined {
    if (isTold(id)) return PERSON_TOLD[id];
    if (metIn !== 'errand') return reachOf(metIn);
    const who = BY_ERRAND[id];
    guardNotNull(who, `no errand is ${id}'s`);
    return known(who);
}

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
        ...withReveal(personTold(p)),
    };
}

function bossEntry(boss: DesBoss): ReferenceEntry {
    const t = DES_BOSS_TEXT[boss];
    return {
        id: bossEntryId(boss),
        title: t.title,
        summary: t.summary,
        where: t.where,
        notes: [t.tip, `It leaves the ${t.soul}.`],
        icon: demonPictureId(boss),
        revealWhen: demonNamed(boss),
        done: beaten(boss),
    };
}

const howEntry = (h: DesHowTo): ReferenceEntry => ({
    id: `how_${h.id}`,
    title: h.title,
    ...(h.summary ? { summary: h.summary } : {}),
    ...(h.rows ? { rows: h.rows.map(r => ({ ...r })) } : {}),
    ...(h.notes ? { notes: [...h.notes] } : {}),
});

/** A ring, listed once it is carried. */
function ringEntry([, id, title]: (typeof DES_RINGS)[number]): ReferenceEntry {
    const summary = DES_RING_TEXT[id];
    guardNotNull(summary, `nothing is told of ${id}`);
    const held: Condition = { has: id };
    return { id: `ring_${id}`, title, summary, item: id, when: held, done: held, revealWhen: held };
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
            badge: '',
            intro: 'Each part opens once the first demon of its world is beaten.',
            entries: DES_STORY_ORDER.map(stage => {
                const t = DES_STORY[stage];
                return { id: storyEntryId(stage), title: t.title, summary: t.summary, notes: [...t.notes], ...withReveal(reachOf(stage)) };
            }),
        },
        {
            id: 'people',
            title: 'Characters',
            badge: '',
            intro: 'Those who live in the Nexus are here from the start, the rest as you meet them.',
            entries: DES_PEOPLE.map(personEntry),
        },
        {
            id: 'controls',
            title: 'Controls',
            badge: '',
            pad: 'ps',
            intro: 'The PlayStation 3 pad, as the game sets it.',
            entries: DES_CONTROLS.map(howEntry),
        },
        {
            id: 'how_to_play',
            title: 'How to Play',
            badge: '',
            intro: 'What the game leaves you to find out.',
            entries: DES_HOW_TO_PLAY.map(howEntry),
        },
        {
            id: 'rings_found',
            title: 'Rings',
            badge: '',
            intro: 'What each ring you have found does while you wear it. You can wear two.',
            entries: DES_RINGS.map(ringEntry),
        },
        { id: 'demons', title: 'Demons', badge: '', intro: 'Each is here once its fight has begun.', entries: DES_BOSSES.map(bossEntry) },
    ];
}

export const DES_MANUAL: ReferenceSection[] = manualSections();

/** The enemies' list (enemies.ts, pack.ts) by its Reference id. */
export const ENEMIES_SECTION_ID = 'enemies';

/** Ref as the game's manual, page by page, in the order of the other games' (mabelguide#540). */
export const DES_MANUAL_PAGES: Manual = {
    sections: [
        { id: 'story', title: 'Story', kind: 'story', ref: 'backstory', soFar: DES_STORY_SECTION_ID },
        { id: 'characters', title: 'Characters', kind: 'people', ref: 'people' },
        { id: 'controls', title: 'Controls', kind: 'controls', ref: 'controls' },
        { id: 'on_screen', title: 'On screen', kind: 'onScreen', picture: DES_SCREEN_PICTURE_ID, callouts: DES_CALLOUTS },
        /* folded cards: this kind must name a pad, and draws none when no row here has a button */
        { id: 'how_to_play', title: 'How to play', kind: 'controls', pad: 'ps', ref: 'how_to_play' },
        { id: 'rings', title: 'Rings', kind: 'items', ref: 'rings_found' },
        { id: 'enemies', title: 'Enemies', kind: 'bestiary', ref: ENEMIES_SECTION_ID },
        { id: 'demons', title: 'Demons', kind: 'items', ref: 'demons' },
    ],
};
