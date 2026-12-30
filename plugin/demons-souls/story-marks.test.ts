import { evaluate, type Condition, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { DES_ALL_GROUPS } from './evidence.js';
import { fakeDesGuest, fakeDesMemory } from './fixtures/fake-des.js';
import { NEXUS, playedOn, stateOf, type Told } from './fixtures/saves.js';
import { desState, readDesRaw } from './source.js';
import { known } from './known.js';
import { cameToNexus, NOT_IN_NEXUS, story, STORY_MARKS, type StoryMark } from './story-marks.js';

const TITLE = 0xffffffff;
const PALACE = 0x02000000;
const asked = (c: Condition, state: GameState | undefined): string => {
    if (!state) throw new Error('no state');
    return evaluate(c, state);
};

/* every mark's flags, written out here and not read from the table */
const FLAGS: Readonly<Record<StoryMark, readonly [number, readonly number[]]>> = {
    nexus: [1, [30]],
    archstones: [1, [8030]],
    palaceEnd: [2, [4480]],
    below: [1, [40, 70]],
    mainGate: [2, [0]],
    bigGate: [2, [1040]],
    tunnelGate: [6, [0]],
    magma: [6, [20]],
    arrowMachine: [4, [352]],
    reviverDead: [4, [390]],
    firstChain: [4, [540]],
    secondChain: [4, [541]],
    mausoleum: [2, [211]],
    ostrava1: [2, [10501, 11790, 1700, 1702, 16001, 16002, 16005, 16006, 16007, 16008, 16009, 16010, 16011, 16012, 16013, 16014, 16015, 16016, 16017, 16018]],
    ostrava2: [2, [11790, 1700, 1702, 16006, 16007, 16009, 16010, 16011, 16012, 16013, 16014, 16015, 16016, 16017]],
    ostrava3: [2, [11790, 1700, 1702, 16012, 16013, 16016, 16017]],
    ostravaDead: [2, [16004]],
    biorrFree: [2, [1711, 1712, 16061, 16062, 16065, 16066, 16067, 16068, 16069, 16070, 16071, 16072, 16073, 16074, 16075, 16076, 16077]],
    biorrDead: [2, [16064]],
    bligeFree: [3, [639, 16051, 16052, 16055]],
    bligeDead: [3, [16054]],
    frekeAgreed: [4, [170]],
    frekeDead: [4, [172]],
    urbainSafe: [3, [1250]],
    urbainThanks: [3, [1157]],
    urbainDead: [3, [1159]],
    yuriaKilled: [1, [261]],
    doranYields: [2, [330, 16281]],
    doranDead: [2, [16283]],
    rydellFree: [4, [154, 16373]],
    rydellDead: [4, [156]],
};
const IDS = Object.keys(STORY_MARKS).filter((id): id is StoryMark => id in FLAGS);

describe('DES-55: how far the story has got', () => {
    it('has every mark written out here', () => expect(IDS).toEqual(Object.keys(FLAGS)));

    it.each(IDS)('%s: by its own flags alone, from its own world and from any other', id => {
        const [world, flags] = FLAGS[id];
        const home = world << 24;
        const elsewhere = home === NEXUS ? PALACE : NEXUS;
        for (const area of [home, elsewhere]) {
            expect(asked(story(id), stateOf({ area }))).toBe('unmet');
            for (const flag of flags) expect(asked(story(id), stateOf({ area, told: [[world, flag]] })), `${flag}`).toBe('met');
        }
        /* the same number in another world is another flag */
        const own = flags.filter(f => f < 3200);
        const other = world === 5 ? 6 : 5;
        expect(asked(story(id), stateOf({ area: elsewhere, told: own.map((f): Told => [other, f]) }))).toBe('unmet');
    });

    it('takes a death in the Nexus for having got there, and thanks for given with the phantom dead and the door open, unless he was struck', () => {
        for (const area of [NEXUS, PALACE]) {
            expect(asked(story('biorrFree'), stateOf({ area, told: [[1, 241]] }))).toBe('met');
            expect(asked(story('urbainThanks'), stateOf({ area, told: [[1, 271]] }))).toBe('met');
            expect(asked(story('urbainThanks'), stateOf({ area, told: [[3, 1250], [3, 1064]] }))).toBe('met');
            for (const told of [[[3, 1250]], [[3, 1064]], [[3, 1250], [3, 1064], [3, 1158]]] as const) expect(asked(story('urbainThanks'), stateOf({ area, told }))).toBe('unmet');
        }
    });

    it('goes on saying who was helped once they are dead, for as long as the save is played', () => {
        const dead = (flag: number) => ({ area: PALACE, eventFlags: [flag] });
        const [helped, killed, title, again] = playedOn(dead(16009), dead(16004), { area: TITLE }, dead(16004));
        for (const id of ['ostrava1', 'ostrava2'] as const) expect([helped, killed, title, again].map(s => asked(story(id), s)), id).toEqual(['met', 'met', 'unknown', 'unmet']);
        expect(asked(story('ostrava3'), killed)).toBe('unmet');
        const [, fallen] = playedOn(dead(16061), dead(16064));
        expect(asked(story('biorrFree'), fallen)).toBe('met');
        /* anything else is as the flags are now */
        const [, shut] = playedOn(dead(0), { area: PALACE });
        expect(asked(story('mainGate'), shut)).toBe('unmet');
    });

    it('takes someone for there once the Nexus was reached and its flag of their absence is clear', () => {
        for (const who of ['freke', 'yuria', 'urbain'] as const) {
            const gone: Told = [1, NOT_IN_NEXUS[who]];
            const been: Told = [1, 30];
            expect(asked(cameToNexus(who), stateOf({ told: [] })), who).toBe('unmet');
            expect(asked(cameToNexus(who), stateOf({ told: [been, gone] })), who).toBe('unmet');
            expect(asked(cameToNexus(who), stateOf({ told: [been] })), who).toBe('met');
            expect(asked(cameToNexus(who), stateOf({ area: PALACE, told: [been] })), who).toBe('met');
        }
    });

    it('is as at the last read all through a load, and forgotten at the title', () => {
        const [played, loading, title, next] = playedOn(
            { area: PALACE, eventFlags: [0, 16001] },
            /* the next world's flags are half there */
            { area: PALACE, loading: true },
            { area: TITLE },
            { area: PALACE, loading: true },
        );
        for (const state of [played, loading]) for (const id of ['mainGate', 'ostrava1'] as const) expect(asked(story(id), state), id).toBe('met');
        for (const state of [title, next]) expect(asked(story('mainGate'), state)).toBe('unknown');
        expect(asked(known('ostrava'), loading)).toBe('met');
        expect(asked(known('ostrava'), title)).toBe('unknown');
    });

    it('is unread while its group is off, and nothing else is', () => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ eventFlags: [0, 30] })));
        if (!raw) throw new Error('no read');
        const flagsWith = (tracked: typeof DES_ALL_GROUPS) => Object.keys(desState(raw, 1, tracked).flags);
        const all = flagsWith(DES_ALL_GROUPS);
        const without = flagsWith(new Set([...DES_ALL_GROUPS].filter(g => g !== 'story')));
        const left = all.filter(f => !without.includes(f));
        expect(left).toHaveLength(IDS.length + 3 + 8);
        expect(left.filter(f => !/^(story|in-nexus|known)-/.test(f))).toEqual([]);
    });
});

describe('DES-59: who may be named', () => {
    const near = (entity: number) => ({ entity, stand: [500, 0, 501, 0] as const, team: 8 });
    it('is someone come near, for as long as the save is played', () => {
        const [before, met, away, title] = playedOn({ area: PALACE }, { area: PALACE, characters: [near(624)] }, { area: PALACE }, { area: TITLE });
        expect([before, met, away, title].map(s => asked(known('ostrava'), s))).toEqual(['unmet', 'met', 'met', 'unknown']);
        expect(asked(known('biorr'), met)).toBe('unmet');
    });

    it.each([
        ['ostrava', 2, 16001],
        ['ostrava', 2, 16004],
        ['biorr', 2, 16061],
        ['blige', 3, 16051],
        ['freke', 4, 170],
        ['urbain', 3, 1250],
        ['urbain', 3, 1159],
        ['yuria', 1, 261],
        ['doran', 2, 211],
        ['rydell', 4, 16373],
    ] as const)('%s is known by flag %i:%i, whatever was forgotten', (who, world, flag) => {
        expect(asked(known(who), stateOf({}))).toBe('unmet');
        expect(asked(known(who), stateOf({ told: [[world, flag]] }))).toBe('met');
    });
    /* desb01 and dslv04 read these of a save that had freed nobody */
    it('is nobody but the one already helped, in a save just past the first demon', () => {
        const state = stateOf({ told: [[1, 30], [1, 8030], [1, 224], [1, 263], [1, 273], [2, 0], [2, 16005], [2, 16060], [2, 16280]] });
        /* 16005, him in hiding, comes only after his thanks (scripts.test.ts): that player had met him */
        expect(asked(known('ostrava'), state)).toBe('met');
        for (const who of ['biorr', 'blige', 'freke', 'urbain', 'yuria', 'doran', 'rydell'] as const) expect(asked(known(who), state), who).toBe('unmet');
    });
});
