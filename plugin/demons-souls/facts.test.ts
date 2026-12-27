import {
    createEvaluationContext,
    evaluate,
    findNextStep,
    getActiveChips,
    namesMatcher,
    packViewsFor,
    unseenNames,
    type GameState,
    type SpoilerLevel,
} from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { DEMON_FLAG } from './addresses.js';
import { NEXUS, stateOf as savedAs, type Told } from './fixtures/saves.js';
import { DES_BOSSES } from './manual.js';
import { DES_BOSS_TEXT } from './manual-text.js';
import { desPack } from './pack.js';
import { DES_PEOPLE_NAMES } from './people.js';

/* the Nexus marks each person who hasn't come to it, on every load */
const NOBODY_CAME: readonly Told[] = [[1, 224], [1, 263], [1, 273]];
const stateOf = (save: Parameters<typeof savedAs>[0]) => savedAs({ ...save, told: [...NOBODY_CAME, ...(save.told ?? [])] });
const factsOf = (state: GameState) => packViewsFor(desPack, state).facts;
const contextOf = (state: GameState) => createEvaluationContext(desPack.catalogue, state);
/* the app drops a line that names what the level holds back, before it is sent */
function dropped(level: SpoilerLevel, state: GameState): string[] {
    const names = unseenNames({ catalogue: desPack.catalogue, state, ctx: contextOf(state), level, isRevealed: () => false, unvisitedAreas: [] });
    return factsOf(state).filter(namesMatcher(names));
}

/* the game's own flags, a demon or a scene at a time, with a world begun out of the list's order */
const STORY: readonly Told[] = [
    [1, 30], [2, 0], [2, 4096], [1, 8030], [4, 352], [4, 5123], [6, 6174], [6, 6272], [6, 6400], [3, 4756], [3, 4895], [3, 4992],
    [4, 5251], [4, 5380], [5, 5650], [5, 5770], [5, 5888], [2, 4224], [2, 1040], [2, 4360], [2, 4480], [1, 40],
];
const STAGES = [0, ...STORY.map((_, n) => n + 1)];
const upTo = (n: number) => STORY.slice(0, n);
/** Ostrava thanked in parts 1 and 2, Biorr dead in his cell, Freke free. */
const PEOPLE: readonly Told[] = [[2, 16006], [2, 16064], [4, 170]];

describe('DES-62: what the chat is told of the save', () => {
    it('is nothing of the story at the title', () => expect(factsOf(stateOf({ area: 0xffffffff, told: STORY }))).toEqual(['At the title screen']));

    it.each(STAGES)('has the next step and the way to it, and the app drops of it no more than what to bring, after %i marks', n => {
        const now = stateOf({ told: upTo(n) });
        const next = findNextStep(desPack.catalogue.walkthrough ?? { chapters: [] }, now, contextOf(now));
        const said = factsOf(now);
        expect(said.some(f => f.startsWith('Missions’ next step'))).toBe(next !== null);
        if (next) expect(said.join(' ')).toContain(`Missions’ next step: "${next.step.title}" The way to that step: ${next.step.text}`);
        /* a sentence each, and only one that says to bring something the player hasn't got */
        for (const level of ['left', 'found'] as const)
            for (const line of dropped(level, now)) expect(line, level).toMatch(/^(Bring|There is no way back up|The demon past the last fog)[^.]*(turpentine|Lotus|Thief’s Ring)[^.]*\.$/);
    });

    it.each(STAGES)('names the demons beaten and no other, and nobody not met, after %i marks', n => {
        const told = upTo(n);
        const said = factsOf(stateOf({ told })).join('\n');
        const isBeaten = (boss: (typeof DES_BOSSES)[number]) => told.some(([, flag]) => flag === DEMON_FLAG[boss]);
        for (const boss of DES_BOSSES) expect(said.includes(DES_BOSS_TEXT[boss].title), boss).toBe(isBeaten(boss));
        /* Ref tells of these two once their world's first demon is beaten */
        const toldOf = { freke: isBeaten('fools-idol'), urbain: isBeaten('adjudicator'), monumental: true, maiden: true };
        const away = Object.entries(DES_PEOPLE_NAMES).filter(([id]) => !Object.entries(toldOf).some(([who, isTold]) => who === id && isTold));
        for (const [, name] of away) expect(said, name).not.toContain(name);
        expect(said).not.toMatch(/Allant|False King|Old One/);
        expect(said.includes('The end of the game isn’t open yet')).toBe(!told.some(([, flag]) => flag === 4480));
        expect(said.includes('the last demon of Boletarian Palace')).toBe(told.some(([, flag]) => flag === 4480));
    });

    it('says which archstones are open, and the step each world is at, whichever Next leads to', () => {
        expect(factsOf(stateOf({ told: upTo(3) })).join('\n')).toMatch(/Only the Boletarian Palace’s archstone is open/);
        const said = factsOf(stateOf({ told: upTo(6) }));
        expect(said).toContain('All five archstones are open: the worlds can be done in any order');
        expect(said).toContain('Tower of Latria, parts 1 to 3: 2 of 4 steps done, now "Beat the demon of the Tower of Latria, part 2"');
        expect(said).toContain('Shrine of Storms, parts 1 to 3: 0 of 3 steps done, now "Beat the demon of the Shrine of Storms, part 1"');
    });

    it('tells the people to help apart: done, lost, and still to do', () => {
        const said = factsOf(stateOf({ told: [...upTo(6), ...PEOPLE] }));
        const { ostrava, biorr, freke } = DES_PEOPLE_NAMES;
        expect(said).toEqual(expect.arrayContaining([`Side Quests done: ${freke}`, `Side Quests that can’t be done any more: ${biorr}`, `Side Quests begun or found, not done: ${ostrava}`]));
    });

    it('fits in the 2 KB the app sends, at every point and with everybody met', () => {
        for (const n of STAGES) {
            const now = stateOf({ told: [...upTo(n), ...PEOPLE], keys: ['mausoleum-key'] });
            expect(new TextEncoder().encode(factsOf(now).join('\n')).length, `${n}`).toBeLessThan(2048);
        }
    });
});

describe('DES-63: what the chat offers to ask', () => {
    const offered = (told: readonly Told[], area = NEXUS) => {
        const now = stateOf({ told, area });
        return getActiveChips(desPack.catalogue, now, { location: 'here' }).map(c => c.id);
    };
    it('is nothing at the title', () => expect(offered(STORY, 0xffffffff)).toEqual([]));
    it('goes by the save: the worlds once they are open, a stat once levels are sold, the end once every world is done', () => {
        expect(offered(upTo(1))).toEqual(['the_way_there']);
        expect(offered(upTo(3))).toEqual(['the_way_there', 'which_stat']);
        expect(offered(upTo(4))).toEqual(['which_world', 'the_way_there', 'which_stat']);
        expect(offered(upTo(6))).toEqual(['the_way_there', 'which_stat']);
        expect(offered(upTo(21))).toEqual(['before_the_end', 'the_way_there', 'which_stat']);
        expect(offered(upTo(22))).toEqual(['which_stat']);
    });
    it('asks how to beat a demon only in its own part, once its fight has begun and until it is won', () => {
        /* its long health bar, as the part's script marks it */
        const fight = 382;
        const LATRIA = 0x04000000;
        expect(offered(upTo(5), LATRIA)).not.toContain('this_demon');
        expect(offered([...upTo(5), [4, fight]], LATRIA)).toContain('this_demon');
        expect(offered([...upTo(5), [4, fight]], 0x04010000)).not.toContain('this_demon');
        expect(offered([...upTo(6), [4, fight]], LATRIA)).not.toContain('this_demon');
    });
    it('names no demon or person, and asks that the answer name none not met', () => {
        const names = [...DES_BOSSES.map(b => DES_BOSS_TEXT[b].title), ...Object.values(DES_PEOPLE_NAMES)];
        for (const { id, label, prompt } of desPack.catalogue.chips) {
            expect(names.filter(name => `${label} ${prompt}`.includes(name)), id).toEqual([]);
            expect(prompt, id).toContain('Name no demon or person I haven’t met yet');
        }
    });
    it('is always the app’s four at most, its own one among them', () => {
        for (const n of STAGES) expect(offered(upTo(n)).length, `${n}`).toBeLessThanOrEqual(3);
        expect(evaluate({ counter: 'soulLevel', gte: 1 }, stateOf({}))).toBe('met');
    });
});
