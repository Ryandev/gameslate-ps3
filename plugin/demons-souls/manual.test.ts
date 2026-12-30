import { createEvaluationContext, evaluate, manualProblems, manualReachProblems, namesMatcher, referenceFound, spoilerProblems, spoilerView, type GameState, type ReferenceEntry } from '@mabelguide/sdk';
import { describe, expect, it, vi } from 'vitest';
import { DEMON_FLAG } from './addresses.js';
import { DES_KINDS } from './enemies.js';
import { DES_ALL_GROUPS, DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { fakeDesGuest, fakeDesMemory } from './fixtures/fake-des.js';
import { stateOf } from './fixtures/saves.js';
import { DES_RINGS } from './items.js';
import type { DesBoss, DesStoryStage } from './manual-text.js';
import { DES_PEOPLE } from './people-text.js';
import { DES_BOSSES, DES_STORY_ORDER, DES_STORY_SECTION_ID, beatenFlag, bossEntryId, storyEntryId } from './manual.js';
import { desPack } from './pack.js';
import { desState, readDesRaw } from './source.js';

/* not a budget: these tests decode a whole save at every step, seconds each in a loaded check */
vi.setConfig({ testTimeout: 60_000 });

const cat = desPack.catalogue;
const section = (id: string) => {
    const s = cat.reference.find(x => x.id === id);
    if (!s) throw new Error(`no Ref section ${id}`);
    return s;
};
const story = () => section(DES_STORY_SECTION_ID).entries;
const MANUAL_SECTIONS = ['backstory', DES_STORY_SECTION_ID, 'people', 'controls', 'how_to_play', 'rings_found', 'demons'];
const manual = () => cat.reference.filter(s => MANUAL_SECTIONS.includes(s.id));
const allEntries = () => manual().flatMap(s => s.entries);
const texts = (e: ReferenceEntry) => [e.title, e.summary ?? '', e.where ?? '', ...(e.notes ?? []), ...(e.rows ?? []).flatMap(r => [r.label, r.detail])];

/* a save in play with these demons beaten (their event flags set, every other clear), decoded by
 * the shipped source as the live pack reads it */
function save(beatenSoFar: readonly DesBoss[], tracked: ReadonlySet<DesEvidenceGroup> = DES_TRACKED): GameState {
    const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ eventFlags: beatenSoFar.map(b => DEMON_FLAG[b]) })));
    if (!raw) throw new Error('no read');
    return desState(raw, 1, tracked);
}

/* the state the shipped source makes in play on a save with no demon beaten */
const shipped = (): GameState => save([]);

/* a state where no demon beaten is read: the demons group off, as before its runs (and as at the
 * title, where no save is loaded) */
const unread = (): GameState => save([], new Set([...DES_ALL_GROUPS].filter(g => g !== 'demons')));

/* the title, where no save is loaded and no demon is read, with every group on */
function atTitle(): GameState {
    const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ area: 0xffffffff, eventFlags: [DEMON_FLAG.phalanx] })));
    if (!raw) throw new Error('no read');
    return desState(raw, 1, DES_ALL_GROUPS);
}

const reveal = (e: ReferenceEntry, s: GameState) => (e.revealWhen ? evaluate(e.revealWhen, s, createEvaluationContext(cat, s)) : 'met');
const views = (e: ReferenceEntry, s: GameState) => {
    const ctx = createEvaluationContext(cat, s);
    return (['found', 'left', 'all'] as const).map(level =>
        spoilerView(level, { found: referenceFound(e, s, ctx), safe: e.revealWhen ? evaluate(e.revealWhen, s, ctx) : undefined, kind: 'title' }),
    );
};
const opened = (s: GameState) => story().filter(e => reveal(e, s) === 'met').map(e => e.id);

/* the demons of each world, in order, written out here, not read from manual.ts */
const WORLDS: Readonly<Record<string, readonly DesBoss[]>> = {
    palace: ['phalanx', 'tower-knight', 'penetrator'],
    stonefang: ['armor-spider', 'flamelurker', 'dragon-god'],
    latria: ['fools-idol', 'maneater', 'old-monk'],
    shrine: ['adjudicator', 'old-hero', 'storm-king'],
    valley: ['leechmonger', 'dirty-colossus', 'maiden-astraea'],
};
const world = (w: string) => WORLDS[w] ?? [];
const LATER_WORLDS = ['stonefang', 'latria', 'shrine', 'valley'];

/* playthroughs, a demon beaten a step: past the palace's first demon, each later world played
 * whole first (then the palace, then the others in turn), since they open in any order */
const PLAYTHROUGHS: ReadonlyArray<readonly DesBoss[]> = LATER_WORLDS.map(first => [
    'phalanx',
    ...world(first),
    ...world('palace').slice(1),
    ...LATER_WORLDS.filter(w => w !== first).flatMap(world),
]);
const playthroughSteps = (order: readonly DesBoss[]) => [save([]), ...order.map((_, i) => save(order.slice(0, i + 1)))];

describe("DES-10: Ref reads like the game's manual", () => {
    it('DES-10: names the fifteen demons of the five worlds, and not the two whose names give the ending away', () => {
        expect(DES_BOSSES).toEqual(Object.values(WORLDS).flat());
        for (const t of manual().flatMap(s => s.entries.flatMap(texts))) expect(t, t).not.toMatch(/false king/i);
        for (const e of section('demons').entries) expect(e.title, e.id).not.toMatch(/allant|false king|old one|vanguard|blue dragon/i);
    });

    it('DES-10: has the manual’s sections, in a manual’s order', () => expect(cat.reference.map(s => s.id)).toEqual(MANUAL_SECTIONS));

    it('DES-10: leaves no TODO in any entry', () =>
        expect(manual().flatMap(s => [s.title, s.intro ?? '', ...s.entries.flatMap(texts)]).filter(t => /TODO/.test(t))).toEqual([]));

    it('DES-10: draws no text that names a demon or person before it is shown', () => expect(spoilerProblems(cat)).toEqual([]));

    it('DES-10: gives every person and demon a Where line and a one-line summary that doesn’t repeat its name', () => {
        const titled = [...section('people').entries, ...section('demons').entries];
        expect(titled).toHaveLength(DES_PEOPLE.length + DES_BOSSES.length);
        for (const e of titled) {
            expect(e.where, e.id).toBeTruthy();
            expect(e.summary, e.id).toMatch(/^[^\n]{1,90}$/);
            const name = (e.title.split(',')[0] ?? e.title).replace(/^The /, '').trim();
            expect(e.summary?.toLowerCase(), e.id).not.toContain(name.toLowerCase());
        }
    });
});

describe('DES-11: the story so far opens world by world', () => {
    /* which demon each part waits on, written out here, not read from manual.ts */
    const GATES: ReadonlyArray<readonly [DesStoryStage, DesBoss]> = [
        ['palace', 'phalanx'],
        ['stonefang', 'armor-spider'],
        ['latria', 'fools-idol'],
        ['shrine', 'adjudicator'],
        ['valley', 'leechmonger'],
    ];

    it('DES-11: tells the opening, then the palace and the four other worlds', () => {
        expect(DES_STORY_ORDER).toEqual(['fog', 'nexus', 'palace', 'stonefang', 'latria', 'shrine', 'valley']);
        expect(story().map(e => e.id)).toEqual(DES_STORY_ORDER.map(storyEntryId));
    });

    it('DES-11: the shipped source reads every demon the manual names, none beaten on a save with no flag set', () =>
        expect(Object.entries(shipped().flags).filter(([f]) => f.startsWith('beaten-'))).toEqual(
            DES_BOSSES.map(b => [beatenFlag(b), false]),
        ));

    it('DES-11: on a save with no demon beaten, tells the opening and keeps every later part back', () => {
        const [first, ...rest] = story();
        if (!first) throw new Error('no story');
        expect(views(first, shipped())).toEqual(['shown', 'shown', 'shown']);
        expect(rest).toHaveLength(6);
        for (const e of rest) expect(reveal(e, shipped()), e.id).toBe('unmet');
    });

    it.each([
        ['the demons read left out', unread],
        ['the title', atTitle],
    ])('DES-11: with no demon read (%s), draws the opening at every level and every later part as "?" at level 2, at level 1 not at all', (_when, state) => {
        const [first, ...rest] = story();
        if (!first) throw new Error('no story');
        expect(views(first, state())).toEqual(['shown', 'shown', 'shown']);
        for (const e of rest) {
            expect(reveal(e, state()), e.id).toBe('unknown');
            expect(views(e, state()), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    /* a judge read at the first minute that the Tutorial ends in death, with the Maiden beside you */
    it('DES-11: tells of the Nexus, and how the player comes to it, only once they have been there', () => {
        const [first, nexus] = story();
        if (!first || !nexus) throw new Error('no story');
        const saidBy = (e: ReferenceEntry) => [e.title, e.summary, ...(e.notes ?? [])].join(' ');
        expect(saidBy(first)).not.toMatch(/Nexus|death|\bdie|Maiden|archstone/i);
        expect(saidBy(nexus)).toMatch(/finishes with your death/);
        expect(nexus.title).not.toMatch(/Nexus|death/i);
        expect(reveal(nexus, stateOf({ told: [] }))).toBe('unmet');
        for (const told of [[1, 30], [1, 8084], [1, 8088], [2, 4096]] as const) expect(reveal(nexus, stateOf({ told: [told] })), told.join(' ')).toBe('met');
    });

    it.each(GATES)('DES-11, DES-14: %s’s part opens alone once %s is beaten, and stays back with every other demon beaten', (stage, boss) => {
        /* any demon beaten is past the Nexus too, by the first's own flag or by the world been to: only the first's is in this save */
        expect(opened(save([boss])).filter(id => id !== storyEntryId('nexus'))).toEqual([storyEntryId('fog'), storyEntryId(stage)]);
        expect(opened(save(DES_BOSSES.filter(b => b !== boss)))).not.toContain(storyEntryId(stage));
    });
});

describe('DES-12: characters and demons are named once the story reaches them', () => {
    /* pinned as literals, not through the lookup manual.ts makes */
    const FIRST_MET: Readonly<Record<string, DesStoryStage>> = {
        'maiden-in-black': 'fog',
        monumental: 'fog',
        'crestfallen-warrior': 'fog',
        boldwin: 'fog',
        thomas: 'fog',
        ed: 'stonefang',
        freke: 'latria',
        urbain: 'shrine',
    };
    /* told of as their Side Quest is: once met, or their errand begun */
    const BY_ERRAND = ['ostrava', 'biorr', 'yuria', 'blige', 'rydell', 'doran'];
    const inStory = DES_PEOPLE.filter(p => !BY_ERRAND.includes(p.id));
    const STAGE_DEMON: Readonly<Record<DesStoryStage, DesBoss | null>> = {
        fog: null,
        nexus: null,
        palace: 'phalanx',
        stonefang: 'armor-spider',
        latria: 'fools-idol',
        shrine: 'adjudicator',
        valley: 'leechmonger',
    };

    it('DES-12: lists each person with the part they are first met in', () => {
        expect(Object.fromEntries(inStory.map(p => [p.id, p.metIn]))).toEqual(FIRST_MET);
        expect(DES_PEOPLE.filter(p => p.metIn === 'errand').map(p => p.id)).toEqual(BY_ERRAND);
    });

    const steps: GameState[] = PLAYTHROUGHS.flatMap(playthroughSteps);
    /* the names a shown entry must not give away: each gated entry's own name (before any comma) */
    const gated = () => allEntries().filter(e => e.revealWhen !== undefined);
    const nameOf = (e: ReferenceEntry) => (e.title.split(',')[0] ?? e.title).replace(/^The /, '').trim();
    /* a gated person is named by their bare name too ("like Freke"), which a test by the full
     * title passes, and a demon by its short form ("the Colossus"): written out here, not derived
     * from the titles */
    const BARE_NAMES: Readonly<Record<string, string>> = { 'Blacksmith Ed': 'Ed', 'Sage Freke': 'Freke', 'Saint Urbain': 'Urbain', 'Ostrava of Boletaria': 'Ostrava', 'Biorr of the Twin Fangs': 'Biorr', Yuria: 'Yuria', 'Graverobber Blige': 'Blige', 'Lord Rydell': 'Rydell', 'Old King Doran': 'Doran' };
    const SHORT_NAMES: Readonly<Record<string, string>> = { 'Maiden Astraea': 'Astraea', 'Dirty Colossus': 'Colossus', 'Old Monk': 'Monk', 'Dragon God': 'Dragon God' };
    const namesOf = (e: ReferenceEntry) => [nameOf(e), ...[BARE_NAMES[nameOf(e)], SHORT_NAMES[nameOf(e)]].filter(n => n !== undefined)];

    it('DES-12: knows every gated person’s bare name', () =>
        expect(DES_PEOPLE.filter(p => p.metIn !== 'fog').map(p => p.title.split(',')[0])).toEqual(Object.keys(BARE_NAMES)));

    it('DES-12: at every step, no entry shown names a person, demon or part not reached there', () => {
        for (const [i, s] of steps.entries()) {
            const shown = allEntries().filter(e => reveal(e, s) === 'met');
            /* a story part is titled by its world's name, which the HUD and the opening name openly; a ring is no person, and its advice may name it */
            const hidden = gated().filter(e => reveal(e, s) !== 'met' && !e.id.startsWith('story_') && !e.id.startsWith('ring_'));
            for (const h of hidden) {
                /* "Ed" is under namesMatcher's three letters: matched whole and in its own case */
                const names = namesOf(h);
                const named = namesMatcher(names);
                const short = names.filter(n => n.length < 3).map(n => new RegExp(`(?<![\\p{L}\\p{N}])${n}(?![\\p{L}\\p{N}])`, 'u'));
                for (const e of shown)
                    for (const t of texts(e)) expect(named(t) || short.some(re => re.test(t)), `step ${i}: ${e.id} names ${h.id}: ${t}`).toBe(false);
            }
        }
    });

    it('DES-12: names each person once their part opens, and keeps them named at every later step', () => {
        for (const p of inStory) {
            const firstStep = FIRST_MET[p.id];
            if (firstStep === undefined) throw new Error(`no first part for ${p.id}`);
            const demon = STAGE_DEMON[firstStep];
            const e = section('people').entries.find(x => x.id === `person_${p.id}`);
            if (!e) throw new Error(`no entry for ${p.id}`);
            for (const [i, s] of steps.entries()) {
                const met = demon === null || s.flags[beatenFlag(demon)] === true;
                expect(reveal(e, s), `${p.id} at step ${i}`).toBe(met ? 'met' : 'unmet');
            }
            if (demon !== null) {
                expect(reveal(e, unread()), p.id).toBe('unknown');
                expect(views(e, unread()), p.id).toEqual(['withheld', 'masked', 'shown']);
            }
        }
    });

    it('DES-12, DES-14: names each demon beaten, and none that is neither fought nor beaten: a "?"', () => {
        for (const boss of DES_BOSSES) {
            const e = section('demons').entries.find(x => x.id === bossEntryId(boss));
            if (!e) throw new Error(`no entry for ${boss}`);
            expect(reveal(e, unread()), boss).toBe('unknown');
            expect(views(e, unread()), boss).toEqual(['withheld', 'masked', 'shown']);
            expect(reveal(e, shipped()), boss).toBe('unmet');
            expect(reveal(e, save(DES_BOSSES.filter(b => b !== boss))), boss).toBe('unmet');
            expect(reveal(e, save([boss])), boss).toBe('met');
        }
    });
});

describe('DES-64: Ref is the manual, page by page', () => {
    const pages = () => cat.manual?.sections ?? [];

    it('DES-64: has the pages in the other games’ order, each drawing its own section, and leaves no text on none', () => {
        expect(pages().map(s => s.title)).toEqual(['Story', 'Characters', 'Controls', 'On screen', 'How to play', 'Rings', 'Enemies', 'Demons']);
        expect(manualReachProblems(cat)).toEqual([]);
        expect(manualProblems(cat)).toEqual([]);
    });

    it('DES-64: says under no page’s name how many there are to find', () => {
        for (const s of manual().filter(x => x.id !== 'backstory')) expect(s.badge, s.id).toBe('');
        for (const s of manual()) expect((s.intro ?? '').replace('PlayStation 3', ''), s.id).not.toMatch(/\d/);
    });

    /* the shipped source's state with these held, and these people met */
    const withMore = (more: Partial<GameState>): GameState => ({ ...shipped(), ...more });

    it('DES-64: lists a ring once it is carried, with what it does, and none before', () => {
        const rings = section('rings_found').entries;
        expect(rings).toHaveLength(DES_RINGS.length);
        const at = (e: ReferenceEntry, s: GameState) => e.when && evaluate(e.when, s, createEvaluationContext(cat, s));
        const bare = withMore({ inventory: [] });
        expect(rings.filter(e => at(e, bare) !== 'unmet').map(e => e.id)).toEqual([]);
        const held = withMore({ inventory: ['cling-ring'] });
        expect(rings.filter(e => at(e, held) === 'met').map(e => [e.title, e.item])).toEqual([['Cling Ring', 'cling-ring']]);
        for (const e of rings) expect(e.summary, e.id).toMatch(/^[A-Z][^\n]{10,90}\.$/);
    });

    it('DES-64: tells of somebody to help once they are met, at every level, and gives nothing of them before', () => {
        for (const id of ['ostrava', 'biorr', 'yuria', 'blige', 'rydell', 'doran']) {
            const e = section('people').entries.find(x => x.id === `person_${id}`);
            if (!e) throw new Error(`nobody is ${id}`);
            const flags = { ...shipped().flags };
            expect(views(e, withMore({ flags: { ...flags, [`known-${id}`]: false } })), id).toEqual(['withheld', 'masked', 'shown']);
            expect(views(e, withMore({ flags: { ...flags, [`known-${id}`]: true } })), id).toEqual(['shown', 'shown', 'shown']);
        }
    });

    it('DES-64: says on a demon’s page how to beat it, as the list of enemies does, and what it leaves', () => {
        for (const boss of DES_BOSSES) {
            const e = section('demons').entries.find(x => x.id === bossEntryId(boss));
            const kind = DES_KINDS.find(k => k.boss === boss);
            expect(e?.notes, boss).toEqual([kind?.tip, expect.stringMatching(/^It leaves the .+ Demon’s Soul\.$/)]);
        }
    });

    it('DES-64: tells nobody’s fate, nor who anyone turns out to be', () => {
        for (const t of section('people').entries.flatMap(texts)) expect(t).not.toMatch(/prince|\bson\b|dies|kills himself|suicide|assassin|corpse/i);
    });
});

describe('DES-13: How to Play names only the buttons three sources agree on', () => {
    const how = () => [...section('controls').entries, ...section('how_to_play').entries];

    it('DES-13: is drawn at every level from the start', () => {
        for (const e of [...how(), ...section('backstory').entries]) expect(views(e, shipped()), e.id).toEqual(['shown', 'shown', 'shown']);
    });

    it('DES-13: labels its controls rows by the PS3’s sticks and buttons, never the d-pad, Start or Select', () => {
        /* a button with several uses says which after a comma: "Circle, tapped" */
        const labels = how().flatMap(e => (e.rows ?? []).map(r => r.label.split(',')[0]));
        expect(new Set(labels)).toEqual(new Set(['Left stick', 'Right stick', 'Circle', 'R1', 'R2', 'L1', 'L2', 'R3', 'Triangle', 'Square', 'Cross']));
        for (const t of how().flatMap(e => (e.rows ?? []).flatMap(r => [r.label, r.detail]))) expect(t, t).not.toMatch(/d-pad|directional|\bstart\b|\bselect\b/i);
        /* the prose may say "from the start"; the buttons are capitalised */
        for (const t of how().flatMap(texts)) expect(t, t).not.toMatch(/d-pad|directional|\bStart\b|\bSelect\b/);
    });
});
