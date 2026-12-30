import fs from 'node:fs';
import path from 'node:path';
import { ActorNotesFileSchema, ActorFiltersSchema, evaluate, GameStateSchema, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { DEMON_FLAG } from './addresses.js';
import { ENEMY_RANGE, MEET_RANGE } from './characters.js';
import { DES_KINDS, ENEMIES_ASSET, ENEMY_FILTERS, findKind, kindSlug, MEETABLE, metFlag, seenWhen, whereMet, type DesKind } from './enemies.js';
import { fakeDesGuest, fakeDesMemory, type FakeCharacter, type FakeDes } from './fixtures/fake-des.js';
import { fakeEffects, fakeNpcs, type FakeNpc } from './fixtures/fake-param.js';
import { inputFile } from './fixtures/fake-disc.js';
import { DES_BOSSES, DES_MANUAL } from './manual.js';
import { desPack } from './pack.js';
import { DES_BLOCKS } from './places.js';
import { enemyPictureId } from './ref-pictures.js';
import { desSource } from './source.js';
import { blockFile, desExtractor, ENEMY_FILES } from './tools/assets.js';
import { enemyNotes, readKindNumbers } from './tools/enemies.js';
import { readCharacterRows } from './tools/files.js';

const kind = (name: string): DesKind => {
    const found = DES_KINDS.find(k => k.name === name);
    if (!found) throw new Error(`no kind ${name}`);
    return found;
};
const PALACE = 0x02000000;
const [NEUTRAL_LEVEL, HARD_LEVEL] = [7001, 7006];
const EFFECTS = fakeEffects([
    [NEUTRAL_LEVEL, 1],
    [HARD_LEVEL, 1.5],
]);
const npcs = (of: (row: number) => FakeNpc = () => ({})) => fakeNpcs(DES_KINDS.flatMap(k => k.rows).map(row => [row, { level: NEUTRAL_LEVEL, ...of(row) }]));
const built = (of?: (row: number) => FakeNpc) => ActorNotesFileSchema.parse(enemyNotes(npcs(of), EFFECTS)).actors;

/** A game played on: each step's state from the one session. */
function played(...steps: FakeDes[]): GameState[] {
    let now = fakeDesMemory(new Map());
    const session = desSource.createSession({ ...now, read: (at, length) => now.read(at, length) });
    return steps.map(f => {
        now = fakeDesMemory(fakeDesGuest({ area: PALACE, stand: [0, 0, 0, 0], ...f }));
        return GameStateSchema.parse(session?.poll());
    });
}
const DREGLING = 200010;
const at = (east: number, c: FakeCharacter = {}): FakeCharacter => ({ param: DREGLING, stand: [east, 0, 0, 0], ...c });
const seen = (name: string, state: GameState | undefined) => {
    if (!state) throw new Error('no state');
    return evaluate(seenWhen(kind(name)), state);
};

describe('DES-47: the chips over the list', () => {
    const choices = (id: string) => ENEMY_FILTERS.find(f => f.id === id)?.choices ?? [];
    const offered = (f: FakeDes) => {
        const [state] = played(f);
        if (!state) throw new Error('no state');
        return choices('area').filter(c => c.revealWhen === undefined || evaluate(c.revealWhen, state) === 'met').map(c => c.id);
    };
    const list = built();
    const under = (filter: string, choice: string) => DES_KINDS.filter(k => list[kindSlug(k)]?.filters?.[filter]?.includes(choice)).map(k => k.name);
    it('are the bosses, then the areas, and the pack hands them to the list', () => {
        expect(ActorFiltersSchema.parse(desPack.catalogue.actorNotes?.reference?.filters)).toEqual(ENEMY_FILTERS);
        expect(ENEMY_FILTERS.map(f => [f.id, f.label, f.startsOnHere])).toEqual([
            ['kind', 'Kind', undefined],
            ['area', 'Area', true],
        ]);
    });
    it('keep the demons and the Vanguard under Bosses', () => expect(under('kind', 'boss')).toEqual(DES_KINDS.filter(k => k.boss !== undefined).map(k => k.name)));
    it('keep each kind under every part that places it, and offer no part without one', () => {
        for (const { id, area } of DES_BLOCKS) expect(under('area', id), id).toEqual(DES_KINDS.filter(k => k.parts.includes(area)).map(k => k.name));
        expect(choices('area').map(c => c.id)).toEqual(DES_BLOCKS.filter(b => DES_KINDS.some(k => k.parts.includes(b.area))).map(b => b.id));
        expect(under('area', 'boletarian-palace-1')).toContain('Phalanx');
    });
    it('name each part as the Map does, and know it as the place the player is in', () => {
        for (const c of choices('area')) expect(DES_BLOCKS.find(b => b.id === c.locationId)).toMatchObject({ id: c.id, name: c.label });
        expect(played({ area: 0x02010000 })[0]?.locationId).toBe('boletarian-palace-2');
    });
    it('offer no part the player has not reached', () => {
        const opening = ['tutorial-1', 'tutorial-2'];
        expect(offered({ area: 0x08000000 })).toEqual(['tutorial-1']);
        expect(offered({ area: 0x08010000 })).toEqual(opening);
        expect(offered({ eventFlags: [8084] })).toEqual([...opening, 'boletarian-palace-1']);
        expect(offered({ eventFlags: [8084, 8088, DEMON_FLAG.phalanx] })).toEqual([...opening, 'boletarian-palace-1', 'boletarian-palace-2', 'stonefang-tunnel-1']);
    });
});

describe('DES-40: the list of enemies', () => {
    it('has each kind once, under a name and a key of its own, no row in two', () => {
        const rows = DES_KINDS.flatMap(k => [...k.rows, ...(k.phantoms ?? [])]);
        expect(new Set(rows).size).toBe(rows.length);
        expect(new Set(DES_KINDS.map(kindSlug)).size).toBe(DES_KINDS.length);
        for (const k of DES_KINDS) expect(k.parts.length, k.name).toBeGreaterThan(0);
        for (const k of DES_KINDS) if (k.boss === undefined) expect(k.rows.length, k.name).toBeGreaterThan(0);
    });
    it("has the manual's fifteen demons under the manual's names, and says nothing of the two it leaves out", () => {
        const manual = (DES_MANUAL.find(s => s.id === 'demons')?.entries ?? []).map(e => e.title.replaceAll('\u2019', "'"));
        expect(DES_KINDS.flatMap(k => (k.boss !== undefined && k.boss !== 'vanguard' ? [k.name] : [])).sort()).toEqual(manual.sort());
        for (const row of [723000, 400000]) expect(findKind(row)).toBeUndefined();
    });
    it('gives health and souls as the tables have them: the level’s rate, cut to a whole number', () => {
        const actors = built(row => (row === 202070 ? { hp: 101, level: HARD_LEVEL, souls: 40 } : { hp: 50, souls: 7 }));
        expect(actors['hoplite']).toMatchObject({ name: 'Hoplite', hp: 50, stats: [{ label: 'Souls', value: '7' }] });
        /* 101 at 1.5 is 151.5 */
        expect(actors['red_eye_knight']?.hp).toBeUndefined();
        expect(actors['red_eye_knight']?.stats).toEqual([
            { label: 'HP', value: '50 to 151' },
            { label: 'Souls', value: '7 to 40' },
        ]);
    });
    it('leaves out souls a row has none of, and says what does nothing only where it does nothing to any of them', () => {
        const actors = built(row => ({ souls: 0, poison: 999, plague: row === 200000 ? 100 : 999, bleeding: 998 }));
        expect(actors['phalanx']).not.toHaveProperty('stats');
        expect(actors['phalanx']?.immuneTo).toEqual(['Poison', 'Plague']);
        expect(actors['dregling']?.immuneTo).toEqual(['Poison']);
    });
    it('reads the health of the opening’s, which have no level, as the row has it', () => {
        const actors = built(row => (row === 200000 ? { hp: 50, level: 0 } : { hp: 50 }));
        expect(actors['dregling']?.hp).toBe(50);
    });
    it('rounds as the console’s floats do: 10 at 0.7 is 7, not a hair less', () => {
        const effects = fakeEffects([[7005, 0.7]]);
        expect(readKindNumbers(fakeNpcs([[1, { hp: 10, level: 7005 }]]), effects)(1).hp).toBe(7);
        expect(10 * Math.fround(0.7)).toBeLessThan(7);
    });
    it('gives the souls of those that have any', () => {
        expect(built(row => ({ hp: 50, souls: row === 103000 ? 0 : 40 }))['vanguard']?.stats).toEqual([{ label: 'Souls', value: '40' }]);
    });
    it('has no number for the demon another fights for', () => {
        expect(built()['old_monk']).toMatchObject({ name: 'Old Monk', where: ['Tower of Latria, part 3'] });
        expect(built()['old_monk']).not.toHaveProperty('hp');
    });
    it('is refused where a table lacks a row or is another', () => {
        expect(() => readKindNumbers(npcs(), EFFECTS)(1)).toThrow(/no row 1/);
        expect(() => readKindNumbers(npcs(), fakeEffects([]))(200000)).toThrow(/no row 7001, the level of character 200000/);
        expect(() => enemyNotes(EFFECTS, EFFECTS)).toThrow(/not the table npc_param_st/);
        expect(() => enemyNotes(npcs().subarray(0, 0x100), EFFECTS)).toThrow(/past its end/);
    });
    it('names the pictures the demons’ builds make, and none that nothing builds', () => {
        const pictures = Object.values(built()).flatMap(a => a.picture ?? []);
        expect(pictures.sort()).toEqual(DES_BOSSES.map(enemyPictureId).sort());
    });
    it('is built from the param folder alone, and says what it lacks', () => {
        const [npc, effects] = ENEMY_FILES;
        const files = [inputFile(npc, npcs()), inputFile(effects, EFFECTS)];
        expect(desExtractor().listAssets(files, 'folder')).toEqual({ assets: [{ id: ENEMIES_ASSET, label: 'Ref: enemies' }], notes: [] });
        const [out] = desExtractor().buildAsset(ENEMIES_ASSET, files);
        expect(out).toMatchObject({ kind: 'notes', id: ENEMIES_ASSET });
        expect(desPack.catalogue.actorNotes?.file).toBe(`notes/${out?.id}.json`);
        expect(desExtractor().listAssets(files.slice(0, 1), 'folder')).toEqual({ assets: [], notes: [`Ref: enemies: no ${effects}, so no list`] });
        expect(() => desExtractor().buildAsset(ENEMIES_ASSET, files.slice(1))).toThrow(/no gameparam\/npcparam\.param/);
    });
});

describe('DES-41: where each is met', () => {
    it.each<[string, string[]]>([
        ['Phalanx', ['Boletarian Palace, part 1']],
        ['Hoplite', ['Boletarian Palace, parts 1 and 2']],
        ['Fat Official', ['Boletarian Palace, parts 2, 3 and 4', 'Stonefang Tunnel, parts 1 and 2']],
        ['Vanguard', ['Tutorial, part 2', 'Shrine of Storms, part 1']],
    ])('%s: %j', (name, where) => expect(whereMet(kind(name))).toEqual(where));
    it('names a place for every part of every kind', () => {
        const areas = new Set(DES_BLOCKS.map(b => b.area));
        for (const k of DES_KINDS) expect(k.parts.every(p => areas.has(p)), k.name).toBe(true);
    });
});

describe('DES-42: an enemy is named once met', () => {
    it.each<[string, FakeCharacter, boolean]>([
        ['one near', at(MEET_RANGE - 0.5), true],
        ['one across the yard', at(MEET_RANGE + 0.5), false],
        ['one across the yard, struck', at(MEET_RANGE + 0.5, { hp: 10 }), true],
        ['one across the yard, killed at a blow', at(MEET_RANGE + 0.5, { hp: 0 }), true],
        ['one struck too far to be on the Map', at(ENEMY_RANGE + 1, { hp: 10 }), false],
        ['a black phantom', at(2, { param: 200011 }), true],
        ['someone who is no kind of the list', at(2, { param: 0 }), false],
        ['a body', at(2, { hp: 0, hpMax: 0 }), false],
    ])('%s: %o, %s', (_, c, met) => expect(seen('Dregling', played({ characters: [c] })[0])).toBe(met ? 'met' : 'unmet'));
    it('stays named once it is gone, through a load, until another save may be loaded', () => {
        const states = played({ characters: [at(2)] }, {}, { loading: true }, {}, { area: 0xffffffff }, {});
        expect([0, 1, 2, 3, 5].map(i => seen('Dregling', states[i]))).toEqual(['met', 'met', 'met', 'met', 'unmet']);
        /* at the title no save is loaded: not known, never "not met" */
        expect(seen('Dregling', states[4])).toBe('unknown');
    });
    it('meets only that kind', () => {
        const [state] = played({ characters: [at(2)] });
        expect(Object.keys(state?.flags ?? {}).filter(f => f.startsWith('met-') && state?.flags[f])).toEqual(['met-dregling']);
        expect(Object.keys(state?.flags ?? {}).filter(f => f.startsWith('met-'))).toHaveLength(DES_KINDS.length);
    });
    it('names what lives in a part once its demon is beaten, in this play or one before', () => {
        /* Phalanx's flag */
        const [state] = played({ eventFlags: [DEMON_FLAG.phalanx] });
        expect(seen('Hoplite', state)).toBe('met');
        expect(seen('Phalanx', state)).toBe('met');
        expect(seen('Scale Miner', state)).toBe('unmet');
        expect(seen('Tower Knight', state)).toBe('unmet');
    });
    it('names no demon for having been near', () => {
        const [state] = played({ characters: [at(2, { param: 500100, entity: 800 })] });
        expect(seen('Phalanx', state)).toBe('unmet');
        for (const boss of DES_BOSSES) expect(MEETABLE.some(k => k.boss === boss)).toBe(false);
        expect(state?.flags[metFlag(kind('Phalanx'))]).toBe(false);
    });
    it('names the Vanguard as an enemy is: once met', () => {
        const near = played({ characters: [at(2, { param: 103000 })] })[0];
        expect([seen('Vanguard', near), seen('Vanguard', played({})[0])]).toEqual(['met', 'unmet']);
    });
});

describe('DES-43: how to beat each demon', () => {
    it('has a line for each of the fifteen, that names no enemy, person or place', () => {
        const names = [...DES_KINDS.map(k => k.name), ...DES_MANUAL.filter(s => s.id === 'people' || s.id === 'demons').flatMap(s => s.entries.map(e => e.title)), ...DES_BLOCKS.flatMap(b => b.levels.slice(0, 1))];
        const tips = DES_KINDS.flatMap(k => (k.tip === undefined ? [] : [{ name: k.name, tip: k.tip }]));
        expect(tips).toHaveLength(DES_BOSSES.length);
        for (const { name, tip } of tips) for (const other of names) if (other !== 'Prisoner') expect(tip.toLowerCase(), `${name} names ${other}`).not.toContain(other.toLowerCase());
    });
});

/* Set DES_MAP as in characters.test.ts, and DES_PARAM to the disc's PS3_GAME/USRDIR/param folder or a copy of it. */
const DES_MAP = process.env.DES_MAP;
const DES_PARAM = process.env.DES_PARAM;
/* placed, and in no kind: a bullet's owner, dummies, tails of the two that have one, the idol's copies, the demon of the
 * opening, and the two demons left out on purpose */
const NOT_LISTED = [1001, 211098, 211099, 307101, 304010, 507010, 507012, 506001, 605000, 723000, 400000];
/* rows under this are people's and ghosts' */
const FIRST_KIND = 100_000;
const TEAM = 0xe;
const TEAM_PEOPLE = 2;

describe.runIf(DES_MAP)('DES-41: the parts against the disc’s map files', () => {
    const placed = () => {
        const parts = new Map<number, Set<number>>();
        for (const { area } of DES_BLOCKS) {
            const bytes = fs.readFileSync(path.join(DES_MAP ?? '', 'mapstudio', `${blockFile(area)}.msb`));
            for (const row of readCharacterRows(bytes)) parts.set(row, (parts.get(row) ?? new Set()).add(area));
        }
        return parts;
    };
    it('has every row of a kind placed, in the parts it names and no other', () => {
        const parts = placed();
        for (const k of DES_KINDS) {
            const rows = [...k.rows, ...(k.phantoms ?? [])];
            if (rows.length === 0) continue;
            for (const row of rows) expect(parts.has(row), `${k.name} ${row}`).toBe(true);
            expect(new Set(rows.flatMap(row => [...(parts.get(row) ?? [])])), k.name).toEqual(new Set(k.parts));
        }
    });
    it.runIf(DES_PARAM)('leaves out no enemy placed but those it says', () => {
        const people = rowsOfTeam(TEAM_PEOPLE);
        const left = [...placed().keys()].filter(row => row >= FIRST_KIND && !findKind(row) && !people.has(row));
        expect(left.sort((a, b) => a - b)).toEqual(NOT_LISTED.filter(r => r >= FIRST_KIND).sort((a, b) => a - b));
    });
});

const param = (name: string) => fs.readFileSync(path.join(DES_PARAM ?? '', name));
function rowsOfTeam(team: number): Set<number> {
    const b = param(ENEMY_FILES[0]);
    return new Set(Array.from({ length: b.readUInt16BE(0xa) }, (_, i) => [b.readUInt32BE(0x30 + i * 12), b.readUInt32BE(0x34 + i * 12)] as const).flatMap(([row, start]) => (b[start + TEAM] === team ? [row] : [])));
}

describe.runIf(DES_PARAM)('DES-40: the list of the disc', () => {
    it('is one the app takes, each kind but the monk’s with its health', () => {
        const { actors } = ActorNotesFileSchema.parse(enemyNotes(param(ENEMY_FILES[0]), param(ENEMY_FILES[1])));
        expect(Object.keys(actors)).toHaveLength(DES_KINDS.length);
        for (const [key, a] of Object.entries(actors)) {
            const health = a.hp ?? a.stats?.find(s => s.label === 'HP');
            if (key === 'old_monk') expect(health).toBeUndefined();
            else expect(health, key).toBeTruthy();
            for (const { label, value } of a.stats ?? []) expect(value, `${key} ${label}`).toMatch(/^[1-9]/);
        }
    });
    it('has the black phantoms apart: rows with the phantoms’ own effect, and no other', () => {
        const b = param(ENEMY_FILES[0]);
        const starts = new Map(Array.from({ length: b.readUInt16BE(0xa) }, (_, i) => [b.readUInt32BE(0x30 + i * 12), b.readUInt32BE(0x34 + i * 12)] as const));
        const isPhantom = (row: number) => b.readUInt32BE((starts.get(row) ?? 0) + 0x7c) === 7100;
        for (const k of DES_KINDS) {
            for (const row of k.rows) expect(isPhantom(row), `${row}`).toBe(false);
            for (const row of k.phantoms ?? []) expect(isPhantom(row), `${row}`).toBe(true);
        }
    });
});
