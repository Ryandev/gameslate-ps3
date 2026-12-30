import { evaluate, GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { DEMON_FLAG, WORLD_FLAG_COUNT, WORLD_FLAGS } from './addresses.js';
import { PART_DEMON } from './archstones.js';
import { PART_BOSSES } from './bosses.js';
import { DES_KINDS, seenWhen } from './enemies.js';
import { DES_ALL_GROUPS } from './evidence.js';
import { FIGHT_BEGUN } from './fights.js';
import { FAKE_DES, fakeDesGuest, fakeDesMemory, type FakeDes } from './fixtures/fake-des.js';
import type { DesBoss } from './manual-text.js';
import { bossEntryId, DES_BOSSES, DES_MANUAL } from './manual.js';
import { DES_BLOCKS, worldOf } from './places.js';
import { reachedWhen } from './reach.js';
import { desSource, desState, readDesRaw } from './source.js';

const TITLE = 0xffffffff;
const NEXUS = 0x01000000;
const HERE = [0, 0, 0, 0] as const;

/** A game played on: each step's state from the one session. */
function played(...steps: FakeDes[]): GameState[] {
    let now = fakeDesMemory(new Map());
    const session = desSource.createSession({ ...now, read: (at, length) => now.read(at, length) });
    return steps.map(f => {
        now = fakeDesMemory(fakeDesGuest({ stand: HERE, ...f }));
        return GameStateSchema.parse(session?.poll());
    });
}

/** Whether Ref names a demon, asked of its card among the enemies and its page in Demons: they never disagree. */
function named(boss: DesBoss, state: GameState | undefined): string {
    const kind = DES_KINDS.find(k => k.boss === boss);
    const page = DES_MANUAL.find(s => s.id === 'demons')?.entries.find(e => e.id === bossEntryId(boss));
    if (!state || !kind || !page?.revealWhen) throw new Error(`nothing to ask of ${boss}`);
    const answers = [evaluate(seenWhen(kind), state), evaluate(page.revealWhen, state)];
    expect(new Set(answers).size, boss).toBe(1);
    return answers[0] ?? '';
}
const namedIn = (state: GameState | undefined): DesBoss[] => DES_BOSSES.filter(b => named(b, state) === 'met');

/* each demon, its part, and every flag that says its fight has begun, written out here and not read from fights.ts */
const FIGHTS: ReadonlyArray<readonly [DesBoss, number, readonly number[]]> = [
    ['phalanx', 0x02000000, [110]],
    ['tower-knight', 0x02010000, [584]],
    ['penetrator', 0x02020000, [1036]],
    ['adjudicator', 0x03010000, [595]],
    ['old-hero', 0x03020000, [1195]],
    ['storm-king', 0x03030000, [1541]],
    ['fools-idol', 0x04000000, [382]],
    ['maneater', 0x04010000, [523]],
    ['old-monk', 0x04020000, [1030]],
    ['leechmonger', 0x05000000, [162]],
    ['dirty-colossus', 0x05010000, [537]],
    ['maiden-astraea', 0x05020000, [1030]],
    ['armor-spider', 0x06000000, [113]],
    ['flamelurker', 0x06010000, [522]],
    ['dragon-god', 0x06020000, [1050, 6413]],
];
const EACH = FIGHTS.flatMap(([boss, part, flags]) => flags.map((flag): [DesBoss, number, number] => [boss, part, flag]));

describe('DES-44: a demon is named once its fight has begun', () => {
    it('knows a sign for each demon the manual names', () => expect(Object.keys(FIGHT_BEGUN).sort()).toEqual([...DES_BOSSES].sort()));
    it.each(EACH)('%s, in part 0x%x, by flag %i alone', (boss, area, flag) => {
        expect(namedIn(played({ area, eventFlags: [flag] })[0])).toEqual([boss]);
        expect(namedIn(played({ area, eventFlags: [flag - 1, flag + 1, flag - 8, flag + 8] })[0])).toEqual([]);
    });
    it.each(EACH.filter(([, , flag]) => flag < WORLD_FLAG_COUNT))('%s, in part 0x%x, by flag %i, from another world too', (boss, part, flag) => {
        const world = worldOf(part);
        expect(namedIn(played({ area: NEXUS, worldFlags: [[world, flag]] })[0])).toEqual([boss]);
        /* the same number in the Nexus's own flags, and in its bank, is another thing */
        expect(namedIn(played({ area: NEXUS, eventFlags: [flag], worldFlags: [[1, flag]] })[0])).toEqual([]);
    });
    it("reads the world in play from its flags in play: its bank is as old as the load into it", () =>
        expect(namedIn(played({ area: 0x02000000, worldFlags: [[2, 584]] })[0])).toEqual([]));
    it('tells two demons of one number apart by their worlds', () => {
        expect(namedIn(played({ area: 0x05020000, eventFlags: [1030] })[0])).toEqual(['maiden-astraea']);
        expect(namedIn(played({ area: 0x04020000, eventFlags: [1030] })[0])).toEqual(['old-monk']);
    });
    it('names it still after a death, though the game takes the flag back as the part loads again', () => {
        const area = 0x02000000;
        const states = played({ area }, { area, eventFlags: [110] }, { area, loading: true }, { area }, { area: NEXUS });
        expect(states.map(s => named('phalanx', s))).toEqual(['unmet', 'met', 'met', 'met', 'met']);
    });
    it('forgets it at the title, where another save may be loaded, but for what the save keeps', () => {
        const area = 0x02010000;
        const states = played({ area, eventFlags: [110, 584] }, { area: TITLE }, { area, eventFlags: [584] }, { area });
        expect(states.map(s => named('tower-knight', s))).toEqual(['met', 'unknown', 'met', 'met']);
        expect(states.map(s => named('phalanx', s))).toEqual(['met', 'unknown', 'unmet', 'unmet']);
    });
    it('takes no flag for one while a world loads: the numbers may still be the last world’s', () => {
        const [state] = played({ area: 0x05000000, loading: true, eventFlags: [162], worldFlags: [[4, 382]] });
        expect(state?.phase).toBe('loading');
        expect(namedIn(state)).toEqual([]);
    });
    it('knows it through the opening scene itself', () => expect(namedIn(played({ area: 0x02010000, eventFlags: [584], cutsceneSlot: 0 })[0])).toEqual(['tower-knight']));
    it('names one beaten whose fight left no sign, and does not call one fought beaten', () => {
        expect(namedIn(played({ area: NEXUS, eventFlags: [DEMON_FLAG.maneater] })[0])).toEqual(['maneater']);
        expect(played({ area: 0x02010000, eventFlags: [584] })[0]?.flags).toMatchObject({ 'met-tower-knight': true, 'beaten-tower-knight': false });
    });
    it('says nothing of either while the demons are not read', () => {
        const off = new Set([...DES_ALL_GROUPS].filter(g => g !== 'demons'));
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ eventFlags: [584] })), off);
        if (!raw) throw new Error('no read');
        expect(Object.keys(desState(raw, 1, off, new Set(['met-tower-knight'])).flags).filter(f => /^(met-tower|beaten|visited)/.test(f))).toEqual([]);
    });
    it("asks for the mappings again when the worlds' flags are missing, and throws when they stay so", () => {
        const guest = fakeDesGuest({});
        guest.delete(FAKE_DES.FLAGS + WORLD_FLAGS + 0x190);
        const memory = fakeDesMemory(guest);
        expect(() => readDesRaw(memory)).toThrow(/the worlds' own flags at 0x30100850 is unmapped after refreshing/);
        expect(memory.refreshes).toBe(1);
    });
});

describe('DES-45: the name over a boss on the Map', () => {
    const bossOf = (area: number) => PART_BOSSES.get(area)?.map(entity => ({ entity, part: (area >>> 16) & 0xff, stand: [2, 0, 0, 0] as const })) ?? [];
    const labels = (state: GameState | undefined) => state?.enemies?.map(e => e.label);
    it("tells the Fool's Idol from none of its copies, on the Map or as a boss: finding it is the fight", () => {
        const area = 0x04000000;
        const characters = [806, 812, 813].map((entity, i) => ({ entity, part: 0, stand: [2 + i, 0, 0, 0] as const }));
        const [state] = played({ area, characters, eventFlags: [382] });
        expect(namedIn(state)).toEqual(['fools-idol']);
        expect(labels(state)).toEqual(['Enemy', 'Enemy', 'Enemy']);
        expect(state?.enemies?.map(e => e.boss)).toEqual([undefined, undefined, undefined]);
    });
    it.each(FIGHTS.filter(([boss]) => boss !== 'fools-idol'))('%s has its own once its fight has begun, and "Enemy" before', (boss, area, flags) => {
        const characters = [...bossOf(area), { param: 200010, stand: [3, 0, 0, 0] as const }];
        const [before, after] = played({ area, characters }, { area, characters, eventFlags: flags.slice(0, 1) });
        const name = DES_KINDS.find(k => k.boss === boss)?.name;
        const bosses = characters.length - 1;
        expect(name).toBeDefined();
        expect(labels(before)).toEqual(Array.from({ length: bosses + 1 }, () => 'Enemy'));
        expect(labels(after)).toEqual([...Array.from({ length: bosses }, () => name), 'Enemy']);
    });
    it('names the Vanguard in the opening once met, and not where it is one enemy among others', () => {
        const near = { param: 103000, stand: [2, 0, 0, 0] as const };
        expect(labels(played({ area: 0x08010000, characters: [{ ...near, entity: 300, part: 1 }] })[0])).toEqual(['Vanguard']);
        expect(labels(played({ area: 0x03010000, characters: [{ ...near, entity: 300, part: 1 }] })[0])).toEqual(['Enemy']);
    });
    it('never names the two demons Ref leaves out', () => {
        const everything = [...Object.values(DEMON_FLAG), ...FIGHTS.flatMap(([, , flags]) => flags)];
        for (const area of [0x01000000, 0x02030000]) expect(labels(played({ area, characters: bossOf(area), eventFlags: everything })[0]), area.toString(16)).toEqual(['Enemy']);
    });
});

describe('DES-46: the parts the player has reached', () => {
    const reached = (f: FakeDes) =>
        DES_BLOCKS.filter(({ area }) => {
            const when = reachedWhen(area);
            const [state] = played(f);
            return state && when !== undefined && evaluate(when, state) === 'met';
        }).map(b => b.area);
    const LATER_TUTORIAL = [0x08010000, 0x08020000];
    it.each([
        [8084, 0x02000000],
        [8085, 0x03010000],
        [8086, 0x04000000],
        [8087, 0x05000000],
        [8088, 0x06000000],
    ])('flag %i: the first part of a world, 0x%x, and no other', (flag, area) => expect(reached({ eventFlags: [flag] })).toEqual([...LATER_TUTORIAL, area]));
    it.each(LATER_TUTORIAL)('the Tutorial’s later part 0x%x while there, and not before', area => {
        expect(reached({ area })).toEqual([area]);
        expect(reached({ area: 0x08000000 })).toEqual([]);
    });
    it.each(
        FIGHTS.flatMap(([boss, area]) => (DES_BLOCKS.some(b => b.area === area + 0x10000) ? [[boss, area + 0x10000] as const] : [])),
    )('%s beaten: the part after it, 0x%x', (boss, area) => expect(reached({ eventFlags: [DEMON_FLAG[boss]] })).toEqual([area]));
    it("asks nothing of the Nexus and the Tutorial's first part, and something of every other part", () =>
        expect(DES_BLOCKS.filter(b => reachedWhen(b.area) === undefined).map(b => worldOf(b.area))).toEqual([1, 8]));
    it('has a demon for the part before each later one', () => expect(PART_DEMON.size).toBe(FIGHTS.length));
});
