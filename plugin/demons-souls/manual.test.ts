import { createEvaluationContext, evaluate, referenceFound, spoilerProblems, spoilerView, type GameState, type ReferenceEntry } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { DES_ALL_GROUPS } from './evidence.js';
import { fakeDesGuest, fakeDesMemory } from './fixtures/fake-des.js';
import { DES_PEOPLE, type DesBoss, type DesStoryStage } from './manual-text.js';
import { DES_BOSSES, DES_STORY_ORDER, DES_STORY_SECTION_ID, beatenFlag, bossEntryId, storyEntryId } from './manual.js';
import { desPack } from './pack.js';
import { desState, readDesRaw } from './source.js';

const cat = desPack.catalogue;
const section = (id: string) => {
    const s = cat.reference.find(x => x.id === id);
    if (!s) throw new Error(`no Ref section ${id}`);
    return s;
};
const story = () => section(DES_STORY_SECTION_ID).entries;
const MANUAL_SECTIONS = ['backstory', DES_STORY_SECTION_ID, 'people', 'how_to_play', 'demons'];
const manual = () => cat.reference.filter(s => MANUAL_SECTIONS.includes(s.id));
const allEntries = () => manual().flatMap(s => s.entries);
const texts = (e: ReferenceEntry) => [e.title, e.summary ?? '', e.where ?? '', ...(e.notes ?? []), ...(e.rows ?? []).flatMap(r => [r.label, r.detail])];

/* the state the shipped source makes in play, every evidence group on: no demon beaten is read */
function shipped(): GameState {
    const raw = readDesRaw(fakeDesMemory(fakeDesGuest()));
    if (!raw) throw new Error('no read');
    return desState(raw, 1, DES_ALL_GROUPS);
}

/* a save in play with these demons beaten and every other demon's flag read clear */
const save = (beatenSoFar: readonly DesBoss[]): GameState => {
    const s = shipped();
    return { ...s, flags: { ...s.flags, ...Object.fromEntries(DES_BOSSES.map(b => [beatenFlag(b), beatenSoFar.includes(b)])) } };
};

const reveal = (e: ReferenceEntry, s: GameState) => (e.revealWhen ? evaluate(e.revealWhen, s, createEvaluationContext(cat, s)) : 'met');
const views = (e: ReferenceEntry, s: GameState) => {
    const ctx = createEvaluationContext(cat, s);
    return (['found', 'left', 'all'] as const).map(level =>
        spoilerView(level, { found: referenceFound(e, s, ctx), safe: e.revealWhen ? evaluate(e.revealWhen, s, ctx) : undefined, kind: 'title' }),
    );
};
const opened = (s: GameState) => story().filter(e => reveal(e, s) === 'met').map(e => e.id);

describe("DES-10: Ref reads like the game's manual", () => {
    it('DES-10: has the manual’s five sections, in a manual’s order', () => expect(cat.reference.map(s => s.id)).toEqual(MANUAL_SECTIONS));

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
        expect(DES_STORY_ORDER).toEqual(['fog', 'palace', 'stonefang', 'latria', 'shrine', 'valley']);
        expect(story().map(e => e.id)).toEqual(DES_STORY_ORDER.map(storyEntryId));
    });

    it('DES-11: the source reads no demon beaten, with every evidence group on', () =>
        expect(Object.keys(shipped().flags).filter(f => f.startsWith('beaten-'))).toEqual([]));

    it('DES-11: on the shipped state, draws the opening at every level and every later part as "?" at level 2, at level 1 not at all', () => {
        const [first, ...rest] = story();
        if (!first) throw new Error('no story');
        expect(views(first, shipped())).toEqual(['shown', 'shown', 'shown']);
        expect(rest).toHaveLength(5);
        for (const e of rest) {
            expect(reveal(e, shipped()), e.id).toBe('unknown');
            expect(views(e, shipped()), e.id).toEqual(['withheld', 'masked', 'shown']);
        }
    });

    it.each(GATES)('DES-11: %s’s part opens alone once %s is beaten, and stays back with every other demon beaten', (stage, boss) => {
        expect(opened(save([boss]))).toEqual([storyEntryId('fog'), storyEntryId(stage)]);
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
    const STAGE_DEMON: Readonly<Record<DesStoryStage, DesBoss | null>> = {
        fog: null,
        palace: 'phalanx',
        stonefang: 'armor-spider',
        latria: 'fools-idol',
        shrine: 'adjudicator',
        valley: 'leechmonger',
    };

    it('DES-12: lists each person with the part they are first met in', () => expect(Object.fromEntries(DES_PEOPLE.map(p => [p.id, p.metIn]))).toEqual(FIRST_MET));

    /* a playthrough: each step beats one more demon, in the order of the worlds */
    const steps: GameState[] = [save([]), ...DES_BOSSES.map((_, i) => save(DES_BOSSES.slice(0, i + 1)))];
    /* the names a shown entry must not give away: each gated entry's own name (before any comma) */
    const gated = () => allEntries().filter(e => e.revealWhen !== undefined);
    const nameOf = (e: ReferenceEntry) => (e.title.split(',')[0] ?? e.title).replace(/^The /, '').trim();
    /* a gated person is named by their bare name too ("like Freke"), which a test by the full
     * title passes: written out here, not derived from the titles */
    const BARE_NAMES: Readonly<Record<string, string>> = { 'Blacksmith Ed': 'Ed', 'Sage Freke': 'Freke', 'Saint Urbain': 'Urbain' };
    const namesOf = (e: ReferenceEntry) => [nameOf(e), ...(BARE_NAMES[nameOf(e)] === undefined ? [] : [BARE_NAMES[nameOf(e)] ?? ''])];

    it('DES-12: knows every gated person’s bare name', () =>
        expect(DES_PEOPLE.filter(p => p.metIn !== 'fog').map(p => p.title)).toEqual(Object.keys(BARE_NAMES)));

    it('DES-12: at every step, no entry shown names a person, demon or part not reached there', () => {
        for (const [i, s] of steps.entries()) {
            const shown = allEntries().filter(e => reveal(e, s) === 'met');
            const hidden = gated().filter(e => reveal(e, s) !== 'met' && !e.id.startsWith('story_'));
            for (const h of hidden)
                for (const name of namesOf(h)) {
                    const re = new RegExp(`(?<![\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, name === nameOf(h) ? 'iu' : 'u');
                    for (const e of shown) for (const t of texts(e)) expect(re.test(t), `step ${i}: ${e.id} names ${h.id}: ${t}`).toBe(false);
                }
        }
    });

    it('DES-12: names each person once their part opens, and keeps them named at every later step', () => {
        for (const p of DES_PEOPLE) {
            const firstStep = FIRST_MET[p.id];
            if (firstStep === undefined) throw new Error(`no first part for ${p.id}`);
            const demon = STAGE_DEMON[firstStep];
            const from = demon === null ? 0 : DES_BOSSES.indexOf(demon) + 1;
            const e = section('people').entries.find(x => x.id === `person_${p.id}`);
            if (!e) throw new Error(`no entry for ${p.id}`);
            for (const [i, s] of steps.entries()) expect(reveal(e, s), `${p.id} at step ${i}`).toBe(i >= from ? 'met' : 'unmet');
        }
    });

    it('DES-12: names each demon only once it is beaten, as a "?" before', () => {
        for (const boss of DES_BOSSES) {
            const e = section('demons').entries.find(x => x.id === bossEntryId(boss));
            if (!e) throw new Error(`no entry for ${boss}`);
            expect(reveal(e, shipped()), boss).toBe('unknown');
            expect(views(e, shipped()), boss).toEqual(['withheld', 'masked', 'shown']);
            expect(reveal(e, save(DES_BOSSES.filter(b => b !== boss))), boss).toBe('unmet');
            expect(reveal(e, save([boss])), boss).toBe('met');
        }
    });
});

describe('DES-13: How to Play names only the buttons three sources agree on', () => {
    const how = () => section('how_to_play').entries;

    it('DES-13: is drawn at every level from the start', () => {
        for (const e of [...how(), ...section('backstory').entries]) expect(views(e, shipped()), e.id).toEqual(['shown', 'shown', 'shown']);
    });

    it('DES-13: labels its controls rows by the PS3’s sticks and buttons, never the d-pad, Start or Select', () => {
        const labels = how().flatMap(e => (e.rows ?? []).map(r => r.label));
        expect(new Set(labels)).toEqual(new Set(['Left stick', 'Right stick', 'Circle', 'R1', 'R2', 'L1', 'L2', 'R3', 'Triangle', 'Square', 'Cross']));
        for (const t of how().flatMap(e => (e.rows ?? []).flatMap(r => [r.label, r.detail]))) expect(t, t).not.toMatch(/d-pad|directional|\bstart\b|\bselect\b/i);
    });
});
