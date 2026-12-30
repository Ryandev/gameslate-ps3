import { ConditionSchema, createEvaluationContext, evaluate, findNextStep, goalPinMarked, goalPinVisible, placePinMarked, spoilerView, walkthroughReach, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import manifest from '../registry/games/demons-souls/manifest.json' with { type: 'json' };
import { DES_KINDS } from './enemies.js';
import { NEXUS, playedOn, stateOf, type Told } from './fixtures/saves.js';
import { WORLD_VISITED } from './known.js';
import { DES_BOSSES, OUT_OF_THE_TUTORIAL } from './manual.js';
import { DES_BOSS_TEXT } from './demon-text.js';
import { NEXUS_STONES } from './nexus.js';
import { desPack } from './pack.js';
import { DES_PEOPLE_NAMES } from './people.js';
import { PERSON_PICTURES, personPictureId } from './ref-pictures.js';
import { CHAINS, PERSON_PLACES, REVIVER, STEP_SPOTS, stepGoal } from './step-places.js';
import { nexusStonePin } from './tools/maps.js';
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
    ['the Nexus reached', [1, 30], 'step_to_palace'],
    ['the palace entered', [1, 8084], 'step_main_gate'],
    ['the main gate up', [2, 0], 'step_phalanx'],
    ['the first demon', [2, 4096], 'step_archstones'],
    ['the archstones open', [1, 8030], 'step_to_stonefang'],
    ['Stonefang entered', [1, 8088], 'step_tunnel_gate'],
    ['Stonefang’s gate up', [6, 0], 'step_magma'],
    ['the magma cooled', [6, 20], 'step_armor_spider'],
    ['Stonefang 1', [6, 6174], 'step_flamelurker'],
    ['Stonefang 2', [6, 6272], 'step_dragon_god'],
    ['Stonefang 3', [6, 6400], 'step_to_shrine'],
    ['the Shrine entered', [1, 8085], 'step_adjudicator'],
    ['the Shrine 1', [3, 4756], 'step_old_hero'],
    ['the Shrine 2', [3, 4895], 'step_storm_king'],
    ['the Shrine 3', [3, 4992], 'step_to_latria'],
    ['Latria entered', [1, 8086], 'step_arrow_machine'],
    ['the arrow machine off', [4, 352], 'step_reviver_dead'],
    ['the one in the tower dead', [4, 390], 'step_fools_idol'],
    ['Latria 1', [4, 5123], 'step_first_chain'],
    ['the first chain gone', [4, 540], 'step_second_chain'],
    ['the second chain gone', [4, 541], 'step_maneater'],
    ['Latria 2', [4, 5251], 'step_old_monk'],
    ['Latria 3', [4, 5380], 'step_to_valley'],
    ['the Valley entered', [1, 8087], 'step_leechmonger'],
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
        for (const n of [3, 7, 16, 20, 28])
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
        const palace = upTo(5);
        const shrine: Told[] = [[3, 4756], [3, 4895], [3, 4992]];
        expect(nextOf(...palace, ...shrine)).toBe('step_to_stonefang');
        expect(nextOf(...upTo(11), [4, 5123])).toBe('step_to_shrine');
        expect(nextOf(...upTo(11), ...shrine, [4, 5123])).toBe('step_first_chain');
        expect(nextOf(...upTo(11), ...shrine, [2, 4224])).toBe('step_to_latria');
        expect(evaluate(stepOf('step_tower_knight').done, stateOf({ told: [...palace, [2, 4224]] }))).toBe('met');
    });

    /* each flag of the way that a later one proves: without it the list goes on as if it were there */
    it.each([
        ['the Nexus reached', 'the first demon'],
        ['the palace entered', 'the main gate up'],
        ['the main gate up', 'the first demon'],
        ['the archstones open', 'Stonefang 1'],
        ['Stonefang entered', 'Stonefang’s gate up'],
        ['the Shrine entered', 'the Shrine 1'],
        ['Latria entered', 'the arrow machine off'],
        ['the Valley entered', 'the Valley 1'],
        ['Stonefang’s gate up', 'Stonefang 1'],
        ['the magma cooled', 'Stonefang 1'],
        ['the arrow machine off', 'Latria 1'],
        ['the one in the tower dead', 'Latria 1'],
        ['the first chain gone', 'Latria 2'],
        ['the second chain gone', 'Latria 2'],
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
const FREE = ['step_to_stonefang', 'step_tunnel_gate', 'step_flamelurker', 'step_dragon_god', 'step_to_shrine', 'step_adjudicator', 'step_old_hero', 'step_storm_king', 'step_to_latria', 'step_arrow_machine', 'step_first_chain', 'step_old_monk', 'step_to_valley', 'step_leechmonger', 'step_dirty_colossus', 'step_maiden_astraea'];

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
            expect(listed(upTo(4), level), level).toEqual([['way_tutorial', 1], ['way_palace_1', 4]]);
            const open = [['way_tutorial', 1], ['way_palace_1', 4], ['way_stonefang', 1], ['way_shrine', 1], ['way_latria', 1], ['way_valley', 1], ['way_palace_on', 1]];
            expect(listed(upTo(5), level), level).toEqual(open);
            /* Latria begun first: its next step is there to read */
            expect(listed([...upTo(5), [4, 5123]], level), level).toEqual(open.map(([id, n]) => [id, id === 'way_latria' ? 5 : n]));
        }
    });
    /* a suggestion, not a fact of the game: no source or number calls one world the easiest */
    it('says which world we suggest to begin with, and why', () => {
        expect(stepOf('step_to_stonefang').text).toMatch(/We suggest Stonefang Tunnel: many of its miners go on digging until you hit them/);
        expect(STEPS.filter(s => /easiest|easier/i.test(s.text))).toEqual([]);
    });
    it('says that part 2 of the palace can come at any time, and what opens part 3', () => {
        expect(stepOf('step_tower_knight').text).toMatch(/open since the first demon: come back for it whenever you like/);
        expect(stepOf('step_big_gate').text).toMatch(/once an archdemon is beaten, the last demon of any other world/);
    });
});

describe('DES-58: each step’s words, place and pictures', () => {
    it('says in the first sentence where its way starts', () => {
        for (const { id, text } of STEPS) expect(text, id).toMatch(/^From (the|its|behind) [^.]*(room|archstone|archstones|Nexus|gate|pit|cell|statue)\b/);
    });

    it('has a pin on a part’s map for each, marked while it is next', () => {
        for (const { id, pinId = '', locationId = '' } of STEPS) {
            const { goal } = stepGoal(pinId);
            expect(goal, id).toMatchObject({ pinId, locationId });
            expect(goalPinMarked({ ...(goal ? { goal } : {}) }, { pinId, locationId }), id).toBe(true);
            /* a door or a fog gate is there all the same; somebody's place only while Next sends the player to them */
            const person = [...PERSON_PLACES, ...STEP_SPOTS].some(p => p.pinId === pinId);
            expect(goalPinVisible({ ...(goal ? { goal } : {}) }, null), id).toBe(!person);
        }
    });

    /* the fight can't be won while they live, and its fog is close by: Next led straight into it */
    it('sends the player up the tower before the church, whose demon comes back until then', () => {
        const step = stepOf('step_reviver_dead');
        expect(step).toMatchObject({ locationId: 'tower-of-latria-1', pinId: REVIVER.pinId });
        expect(step.text).toMatch(/leave the church alone for now.*high in the tower to the east/);
        /* the church's step can be read before the climb, so it takes nothing as done */
        expect(stepOf('step_fools_idol').text).toMatch(/Once whoever was in the east tower is dead, its demon stays down\./);
        const now = stateOf({ told: [...upTo(16), [4, 352]] });
        expect(nextIn(now)).toBe('step_reviver_dead');
        /* killed before the statue was stopped: not asked for again */
        expect(nextOf(...upTo(16), [4, 390])).toBe('step_arrow_machine');
        expect(nextOf(...upTo(16), [4, 390], [4, 352])).toBe('step_fools_idol');
    });

    /* the mark was on the demon's fog, behind a heart that both chains hold up */
    it('DES-69: sends the player to the top of each small tower before the middle one, whichever chain goes first', () => {
        const latria2 = [...upTo(16), [4, 352], [4, 390], [4, 5123]] as Told[];
        expect(stepOf('step_first_chain')).toMatchObject({ locationId: 'tower-of-latria-2', pinId: CHAINS.first.pinId });
        expect(stepOf('step_second_chain')).toMatchObject({ locationId: 'tower-of-latria-2', pinId: CHAINS.second.pinId });
        expect(nextOf(...latria2, [4, 541])).toBe('step_first_chain');
        expect(nextOf(...latria2, [4, 541], [4, 540])).toBe('step_maneater');
        expect(stepOf('step_maneater').text).not.toMatch(/chain|cage/);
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

    /* a judge read it at the default level on the way there: how the fight turns is for its own page, open once it has begun */
    it('says nothing of how the fight on the bridge turns, which its demon’s page tells', () => {
        expect(stepOf('step_maneater').text).not.toMatch(/second one|another one|two of them|pair/i);
        expect(DES_BOSS_TEXT.maneater.tip).toMatch(/a second flies in/);
    });

    it('says nothing in the Tutorial of where it ends', () => expect(stepOf('step_tutorial').text).not.toMatch(/Nexus|death|\bdie|Maiden/i));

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
        for (const n of [0, 5, 30]) {
            expect(seen(upTo(n), 'left'), `${n}`).toEqual(['masked', 'masked']);
            expect(seen(upTo(n), 'found'), `${n}`).not.toContain('shown');
        }
        for (const level of ['found', 'left', 'all'] as const) expect(seen(upTo(31), level), level).toEqual(['shown', 'shown']);
        const before = walkthrough.chapters.slice(0, -1).flatMap(c => [c.title, ...c.steps.flatMap(s => [s.title, s.text])]).join(' ');
        expect(before).not.toMatch(/below the Nexus|under the Nexus|all five worlds/i);
    });
});

it('DES-56: is read of the Nexus too, where its own flags are the ones in play', () => expect(nextIn(stateOf({ area: NEXUS, told: upTo(5) }))).toBe('step_to_stonefang'));

describe('DES-66: the way through the Nexus', () => {
    const now = (...told: Told[]) => stateOf({ area: NEXUS, told });
    const stoneOf = (world: number) => {
        const stone = NEXUS_STONES.find(s => s.world === world);
        if (!stone) throw new Error(`no stone to ${world}`);
        return stone;
    };
    const pinOf = (world: number) => nexusStonePin(stoneOf(world), [0, 0, 0]);
    const ringed = (step: { locationId?: string | undefined; pinId?: string | undefined }) => {
        const next = { ...(step.locationId ? { locationId: step.locationId } : {}), ...(step.pinId ? { pinId: step.pinId } : {}) };
        return NEXUS_STONES.filter(({ world }) => goalPinMarked({ ...pinOf(world) }, next) || placePinMarked(pinOf(world), next, () => true)).map(s => s.world);
    };

    it('names each stone for where it leads: the palace’s from the first, another once they are open or its world was been to', () => {
        expect(NEXUS_STONES.map(s => pinOf(s.world).label)).toEqual(['Boletarian Palace', 'Shrine of Storms', 'Tower of Latria', 'Valley of Defilement', 'Stonefang Tunnel'].map(n => `Archstone to ${n}`));
        expect(pinOf(2)).not.toHaveProperty('revealWhen');
        const named = (state: GameState) => [3, 4, 5, 6].filter(w => { const when = pinOf(w).revealWhen; return when && evaluate(when, state) === 'met'; });
        expect(named(now([1, 30], [1, 8084], [2, 4096]))).toEqual([]);
        expect(named(now([1, 8030]))).toEqual([3, 4, 5, 6]);
        expect(named(now([1, 8086]))).toEqual([4]);
    });

    it('stands in the Nexus itself, so a world not been to yet doesn’t hold back a name the game has told', () => {
        for (const { world } of NEXUS_STONES) expect(pinOf(world).area).toBe('the-nexus');
    });

    it('rings one stone for every step past the Tutorial but the two in the Nexus: the way to go there, and to go on there', () => {
        const by = Object.fromEntries(STEPS.map(s => [s.id, ringed(s)]));
        expect(by).toMatchObject({ step_to_palace: [2], step_to_shrine: [3], step_to_latria: [4], step_to_valley: [5], step_to_stonefang: [6] });
        expect(by).toMatchObject({ step_magma: [6], step_dragon_god: [6], step_storm_king: [3], step_maneater: [4], step_maiden_astraea: [5], step_palace_end: [2] });
        expect(Object.entries(by).filter(([, worlds]) => worlds.length !== 1).map(([id]) => id)).toEqual(['step_tutorial', 'step_archstones', 'step_below']);
    });

    it('sends the player to the stone itself, and on once they have been through it', () => {
        for (const [id, world] of [['step_to_palace', 2], ['step_to_shrine', 3], ['step_to_latria', 4], ['step_to_valley', 5], ['step_to_stonefang', 6]] as const) {
            const step = stepOf(id);
            expect(step, id).toMatchObject({ locationId: 'the-nexus', pinId: stoneOf(world).pinId });
            const visit = WORLD_VISITED.get(world) ?? NaN;
            expect(evaluate(step.done, now([1, 30])), id).toBe('unmet');
            expect(evaluate(step.done, now([1, visit])), id).toBe('met');
        }
    });

    /* another device may never have seen the player in the Nexus: the save says so, or its stones would read "?" there */
    it('counts the Nexus as reached by the save itself', () => {
        const { locations } = z.object({ locations: z.record(z.string(), z.object({ reachedWhen: ConditionSchema.optional() })) }).parse(manifest);
        expect(locations['the-nexus']?.reachedWhen).toEqual(OUT_OF_THE_TUTORIAL);
    });
});
