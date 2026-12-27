import { createEvaluationContext, evaluate, findNextStep, goalPinMarked, goalPinVisible, spoilerView, walkthroughReach, type GameState } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { DES_KINDS } from './enemies.js';
import { NEXUS, playedOn, stateOf, type Told } from './fixtures/saves.js';
import { DES_BOSSES } from './manual.js';
import { DES_BOSS_TEXT } from './manual-text.js';
import { desPack } from './pack.js';
import { DES_PEOPLE_NAMES } from './people.js';
import { PERSON_PICTURES, personPictureId } from './ref-pictures.js';
import { PERSON_PLACES, stepGoal } from './step-places.js';
import { walkthrough } from './walkthrough.js';

const STEPS = walkthrough.chapters.flatMap(c => c.steps);
const stepOf = (id: string) => {
    const step = STEPS.find(s => s.id === id);
    if (!step?.done) throw new Error(`no step ${id}`);
    return { ...step, done: step.done };
};
const nextIn = (now: GameState) => findNextStep(walkthrough, now, createEvaluationContext(desPack.catalogue, now))?.step.id;
const nextOf = (...told: Told[]) => nextIn(stateOf({ told }));

/* the game's own flags in the list's order, each with the step it brings: written out again, not read from the table */
const WAY: ReadonlyArray<readonly [what: string, told: Told, next: string | undefined]> = [
    ['the Nexus reached', [1, 30], 'step_main_gate'],
    ['the main gate up', [2, 0], 'step_phalanx'],
    ['the first demon', [2, 4096], 'step_archstones'],
    ['the archstones open', [1, 8030], 'step_tunnel_gate'],
    ['Stonefang’s gate up', [6, 0], 'step_magma'],
    ['the magma cooled', [6, 20], 'step_armor_spider'],
    ['Stonefang 1', [6, 6174], 'step_flamelurker'],
    ['Stonefang 2', [6, 6272], 'step_dragon_god'],
    ['Stonefang 3', [6, 6400], 'step_adjudicator'],
    ['the Shrine 1', [3, 4756], 'step_old_hero'],
    ['the Shrine 2', [3, 4895], 'step_storm_king'],
    ['the Shrine 3', [3, 4992], 'step_arrow_machine'],
    ['the arrow machine off', [4, 352], 'step_fools_idol'],
    ['Latria 1', [4, 5123], 'step_maneater'],
    ['Latria 2', [4, 5251], 'step_old_monk'],
    ['Latria 3', [4, 5380], 'step_leechmonger'],
    ['the Valley 1', [5, 5650], 'step_dirty_colossus'],
    ['the Valley 2', [5, 5770], 'step_maiden_astraea'],
    ['the Valley 3', [5, 5888], 'step_tower_knight'],
    ['the palace 2', [2, 4224], 'step_big_gate'],
    ['the big gate up', [2, 1040], 'step_penetrator'],
    ['the palace 3', [2, 4360], 'step_palace_end'],
    ['the palace 4', [2, 4480], 'step_below'],
    ['gone below', [1, 40], undefined],
];
const upTo = (n: number): Told[] => WAY.slice(0, n).map(([, told]) => told);

describe('DES-56: where to go next', () => {
    it('starts with the way out of the Tutorial', () => expect(nextOf()).toBe('step_tutorial'));

    it.each(WAY.map(([what, , next], i) => [what, next, i + 1] as const))('after %s says %s', (_, next, n) => expect(nextOf(...upTo(n))).toBe(next));

    it('says the same from any world, and through a load', () => {
        for (const n of [2, 5, 13, 21])
            for (const world of [1, 2, 3, 4, 5, 6]) expect(nextIn(stateOf({ area: world << 24, told: upTo(n) })), `${n} in ${world}`).toBe(WAY[n - 1]?.[2]);
        const [, loading] = playedOn(
            { area: 0x06000000, eventFlags: [0, 4096, 8030], worldFlags: [[1, 30]] },
            /* a load keeps the flags of every world, and not yet the next one's own */
            { area: 0x06000000, eventFlags: [4096, 8030], loading: true },
        );
        expect(loading && nextIn(loading)).toBe('step_magma');
    });

    it('has no next step at the title, where no save is read', () => expect(nextIn(stateOf({ area: 0xffffffff }))).toBeUndefined());

    it('ticks what the player did in another order, and leaves the rest', () => {
        const palace = upTo(4);
        const shrine: Told[] = [[3, 4756], [3, 4895], [3, 4992]];
        expect(nextOf(...palace, ...shrine)).toBe('step_tunnel_gate');
        expect(nextOf(...upTo(9), [4, 5123])).toBe('step_adjudicator');
        expect(nextOf(...upTo(9), ...shrine, [4, 5123])).toBe('step_maneater');
        expect(nextOf(...upTo(9), ...shrine, [2, 4224])).toBe('step_arrow_machine');
        expect(evaluate(stepOf('step_tower_knight').done, stateOf({ told: [...palace, [2, 4224]] }))).toBe('met');
    });

    /* each flag of the way that a later one proves: without it the list goes on as if it were there */
    it.each([
        ['the Nexus reached', 'the first demon'],
        ['the main gate up', 'the first demon'],
        ['the archstones open', 'Stonefang 1'],
        ['Stonefang’s gate up', 'Stonefang 1'],
        ['the magma cooled', 'Stonefang 1'],
        ['the arrow machine off', 'Latria 1'],
        ['the big gate up', 'the palace 3'],
    ])('goes on without the flag of %s once there is that of %s', (missing, proof) => {
        const from = WAY.findIndex(([what]) => what === proof);
        expect(from).toBeGreaterThan(WAY.findIndex(([what]) => what === missing));
        WAY.forEach(([what, , next], i) => {
            if (i < from) return;
            const told = WAY.slice(0, i + 1).filter(([w]) => w !== missing).map(([, t]) => t);
            expect(nextOf(...told), what).toBe(next);
        });
    });

    it('takes any later world’s first demon for the archstones open', () => {
        for (const flag of [6174, 5123, 4756, 5650]) expect(evaluate(stepOf('step_archstones').done, stateOf({ told: [[2, flag]] })), `${flag}`).toBe('met');
    });

    it('takes the Tutorial for done in every save that is past it', () => {
        for (const visited of [8084, 8085, 8086, 8087, 8088]) expect(nextOf([1, visited]), `${visited}`).not.toBe('step_tutorial');
        expect(nextOf([2, 4096])).toBe('step_archstones');
    });

    it('goes by nothing the player can lose: every step by a flag', () => {
        for (const { id, done } of STEPS) expect(JSON.stringify(done), id).not.toMatch(/"(has|counter|item|at)"/);
    });
});

/* the steps the player lands on with another archstone open too */
const FREE = ['step_tunnel_gate', 'step_flamelurker', 'step_dragon_god', 'step_adjudicator', 'step_old_hero', 'step_storm_king', 'step_arrow_machine', 'step_maneater', 'step_old_monk', 'step_leechmonger', 'step_dirty_colossus', 'step_maiden_astraea'];

describe('DES-57: the order is the player’s', () => {
    it('says so in every step before which another archstone could come, and in no other', () => {
        const said = STEPS.filter(s => /any (other|of the five)( open)? archstones? will do/i.test(s.text)).map(s => s.id);
        expect(said).toEqual(FREE);
    });
    it('lists every world from the archstones’ opening on, each with the step the player is at in it, at the lower spoiler settings too', () => {
        const listed = (told: Told[], level: 'found' | 'left') => {
            const now = stateOf({ told });
            const ctx = createEvaluationContext(desPack.catalogue, now);
            const reach = walkthroughReach(walkthrough, now, ctx);
            const shown = (found: ReturnType<typeof reach.step>, when: (typeof STEPS)[number]['revealWhen']) =>
                spoilerView(level, { found, ...(when ? { safe: evaluate(when, now, ctx) } : {}), kind: 'find' }) === 'shown';
            return walkthrough.chapters.filter(c => shown(reach.chapter(c.id), c.revealWhen)).map(c => [c.id, c.steps.filter(s => shown(reach.step(s.id), s.revealWhen)).length]);
        };
        for (const level of ['found', 'left'] as const) {
            expect(listed(upTo(3), level), level).toEqual([['way_tutorial', 1], ['way_palace_1', 3]]);
            const open = [['way_tutorial', 1], ['way_palace_1', 3], ['way_stonefang', 1], ['way_shrine', 1], ['way_latria', 1], ['way_valley', 1], ['way_palace_on', 1]];
            expect(listed(upTo(4), level), level).toEqual(open);
            /* Latria begun first: its next step is there to read */
            expect(listed([...upTo(4), [4, 5123]], level), level).toEqual(open.map(([id, n]) => [id, id === 'way_latria' ? 3 : n]));
        }
    });
    /* a suggestion, not a fact of the game: no source or number calls one world the easiest */
    it('says which world we suggest to begin with, and why', () => {
        expect(stepOf('step_tunnel_gate').text).toMatch(/We suggest Stonefang Tunnel: many of its miners go on digging until you hit them/);
        expect(STEPS.filter(s => /easiest|easier/i.test(s.text))).toEqual([]);
    });
    it('says that part 2 of the palace can come at any time, and what opens part 3', () => {
        expect(stepOf('step_tower_knight').text).toMatch(/open since the first demon: come back for it whenever you like/);
        expect(stepOf('step_big_gate').text).toMatch(/once an archdemon is beaten, the last demon of any other world/);
    });
});

describe('DES-58: each step’s words, place and pictures', () => {
    it('says in the first sentence where its way starts', () => {
        for (const { id, text } of STEPS) expect(text, id).toMatch(/^From (the|its|behind) [^.]*(room|archstone|archstones|Nexus|gate|pit|cell|machine)\b/);
    });

    it('has a pin on a part’s map for each, marked while it is next', () => {
        for (const { id, pinId = '', locationId = '' } of STEPS) {
            const { goal } = stepGoal(pinId);
            expect(goal, id).toMatchObject({ pinId, locationId });
            expect(goalPinMarked({ ...(goal ? { goal } : {}) }, { pinId, locationId }), id).toBe(true);
            /* a door or a fog gate is there all the same; somebody's place only while Next sends the player to them */
            const person = PERSON_PLACES.some(p => p.pinId === pinId);
            expect(goalPinVisible({ ...(goal ? { goal } : {}) }, null), id).toBe(!person);
        }
    });

    it('shows only pictures the pack builds, of the two who live in the Nexus', () => {
        const built = Object.keys(PERSON_PICTURES).map(personPictureId);
        const shown = STEPS.flatMap(s => (s.shows ?? []).map(p => ('icon' in p ? p.icon : '')));
        expect(shown).toEqual(['ref-person-monumental', 'ref-person-maiden-in-black']);
        for (const icon of shown) expect(built).toContain(icon);
    });

    /* the disc's map: the lever that lifts the gate is up over it (70.5 high), those at the foot of the towers (33.6) open the short ways back */
    it('sends the player to the lever over the main gate, and says the lower one only opens a short way', () =>
        expect(stepOf('step_main_gate').text).toMatch(/The lever is in the room straight across\. Another, at the foot of the stairs beyond, opens a short way back/));

    it('names no demon, and nobody but the two in the Nexus', () => {
        const said = walkthrough.chapters.flatMap(c => [c.title, ...c.steps.flatMap(s => [s.title, s.text])]).join(' ').toLowerCase();
        const demons = [...DES_BOSSES.map(b => DES_BOSS_TEXT[b].title), ...DES_KINDS.filter(k => k.boss).map(k => k.name), 'Vanguard', 'Allant', 'The Old One', 'Garl', 'Selen'];
        const people = Object.entries(DES_PEOPLE_NAMES).filter(([id]) => id !== 'monumental' && id !== 'maiden').map(([, name]) => name);
        expect(demons.length).toBeGreaterThan(20);
        for (const name of [...demons, ...people]) for (const word of [name, name.split(/,| of /)[0] ?? name]) expect(said).not.toContain(word.toLowerCase());
    });

    it('keeps the end back, title and all, until every world is done', () => {
        const end = walkthrough.chapters.at(-1);
        const step = end?.steps[0];
        if (!end?.revealWhen || !step?.revealWhen) throw new Error('no end');
        const { revealWhen } = end;
        const seen = (told: Told[], level: 'found' | 'left' | 'all') => {
            const now = stateOf({ told });
            const ctx = createEvaluationContext(desPack.catalogue, now);
            const reach = walkthroughReach(walkthrough, now, ctx);
            const safe = evaluate(revealWhen, now, ctx);
            return [spoilerView(level, { found: reach.chapter(end.id), safe, kind: 'title' }), spoilerView(level, { found: reach.step(step.id), safe, kind: 'title' })];
        };
        for (const n of [0, 4, 22]) {
            expect(seen(upTo(n), 'left'), `${n}`).toEqual(['masked', 'masked']);
            expect(seen(upTo(n), 'found'), `${n}`).not.toContain('shown');
        }
        for (const level of ['found', 'left', 'all'] as const) expect(seen(upTo(23), level), level).toEqual(['shown', 'shown']);
        const before = walkthrough.chapters.slice(0, -1).flatMap(c => [c.title, ...c.steps.flatMap(s => [s.title, s.text])]).join(' ');
        expect(before).not.toMatch(/below the Nexus|under the Nexus|all five worlds/i);
    });
});

it('DES-56: is read of the Nexus too, where its own flags are the ones in play', () => expect(nextIn(stateOf({ area: NEXUS, told: upTo(4) }))).toBe('step_tunnel_gate'));
