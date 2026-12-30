import { createEvaluationContext, evaluate, findRowPin, getMissionReach, spoilerView, type Catalogue, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { stateOf, type Told } from './fixtures/saves.js';
import { desPack } from './pack.js';
import { DES_PEOPLE_HERE, DES_PEOPLE_NAMES } from './people.js';
import { missions } from './quests.js';
import { PERSON_PLACES } from './step-places.js';

type Mission = Catalogue['missions'][number];
const ctx = (now: GameState) => createEvaluationContext(desPack.catalogue, now);
const questOf = (id: string): Mission => {
    const quest = missions.find(m => m.id === id);
    if (!quest) throw new Error(`no quest ${id}`);
    return quest;
};

/* a mission's reach as the app hands it to a spoiler level */
const FOUND = { reached: 'met', ahead: 'unmet', unknown: 'unknown' } as const;

interface Stage {
    readonly told: readonly Told[];
    readonly keys?: readonly string[];
    /** the person the player stands by, whose name a key alone never gives */
    readonly near?: number;
    readonly steps: readonly string[];
    /** the pin's entity, or null once there is nobody to go to */
    readonly at: number | null;
    readonly end?: 'done' | 'failed';
}
const NEXUS_LOADED: Told = [1, 30];
const FREKE_GONE: Told = [1, 224];
const YURIA_GONE: Told = [1, 263];
const URBAIN_GONE: Told = [1, 273];

/* each errand as the save goes through it. A person's state is one flag at a time, so a stage lists all it holds */
const COURSES: Readonly<Record<string, readonly Stage[]>> = {
    quest_ostrava: [
        { told: [[2, 16000]], steps: [], at: 624 },
        { told: [[2, 16001]], steps: ['one'], at: 620 },
        { told: [[2, 16005]], steps: ['one'], at: 620 },
        { told: [[2, 16009]], steps: ['one', 'two'], at: 621 },
        { told: [[2, 16010]], steps: ['one', 'two'], at: 621 },
        { told: [[2, 16013]], steps: ['one', 'two', 'three'], at: 626 },
        { told: [[2, 16016]], keys: ['mausoleum-key'], steps: ['one', 'two', 'three', 'four'], at: null, end: 'done' },
        /* the key taken from where he fell */
        { told: [[2, 16004]], steps: [], at: null, end: 'failed' },
        /* his thanks for the first part are kept, and his death in the last says he had got there */
        { told: [[2, 16004], [2, 10501]], steps: ['one'], at: null, end: 'failed' },
        { told: [[2, 16004], [2, 1700]], steps: ['one', 'two', 'three'], at: null, end: 'failed' },
        { told: [[2, 16004]], keys: ['mausoleum-key'], steps: ['one', 'two', 'three', 'four'], at: null, end: 'done' },
    ],
    quest_biorr: [
        { told: [[2, 16060]], steps: [], at: 622 },
        { told: [[2, 16060]], keys: ['iron-ring-of-keys'], near: 622, steps: ['keys'], at: 622 },
        { told: [[2, 16061]], steps: ['keys', 'cell'], at: null, end: 'done' },
        { told: [[2, 16074]], steps: ['keys', 'cell'], at: null, end: 'done' },
        { told: [[2, 16064], [1, 241]], steps: ['keys', 'cell'], at: null, end: 'done' },
        { told: [[2, 16064]], steps: [], at: null, end: 'failed' },
    ],
    quest_yuria: [
        { told: [NEXUS_LOADED, YURIA_GONE], steps: [], at: 625 },
        { told: [NEXUS_LOADED, YURIA_GONE], keys: ['bloody-iron-key'], near: 625, steps: ['key'], at: 625 },
        { told: [NEXUS_LOADED], steps: ['key', 'tower'], at: null, end: 'done' },
        { told: [NEXUS_LOADED, YURIA_GONE, [1, 261]], steps: ['key', 'tower'], at: null, end: 'done' },
    ],
    quest_freke: [
        { told: [NEXUS_LOADED, FREKE_GONE], steps: [], at: 640 },
        { told: [NEXUS_LOADED, FREKE_GONE], keys: ['prison-of-hope-special-key'], near: 640, steps: ['key'], at: 640 },
        { told: [NEXUS_LOADED, FREKE_GONE, [4, 170]], steps: ['key', 'cell'], at: null, end: 'done' },
        { told: [NEXUS_LOADED], steps: ['key', 'cell'], at: null, end: 'done' },
        { told: [NEXUS_LOADED, FREKE_GONE, [4, 172]], steps: [], at: null, end: 'failed' },
    ],
    quest_urbain: [
        { told: [NEXUS_LOADED, URBAIN_GONE], steps: [], at: 635 },
        { told: [NEXUS_LOADED, URBAIN_GONE, [3, 1250]], steps: ['phantom'], at: 635 },
        { told: [NEXUS_LOADED, URBAIN_GONE, [3, 1157]], steps: ['phantom', 'door'], at: null, end: 'done' },
        { told: [NEXUS_LOADED], steps: ['phantom', 'door'], at: null, end: 'done' },
        /* killed in the Nexus: he had got there */
        { told: [NEXUS_LOADED, URBAIN_GONE, [1, 271]], steps: ['phantom', 'door'], at: null, end: 'done' },
        { told: [NEXUS_LOADED, URBAIN_GONE, [3, 1159]], steps: [], at: null, end: 'failed' },
    ],
    quest_blige: [
        { told: [[3, 16050]], steps: [], at: 633 },
        { told: [[3, 639]], steps: [], at: null, end: 'done' },
        { told: [[3, 16055]], steps: [], at: null, end: 'done' },
        { told: [[3, 16054]], steps: [], at: null, end: 'failed' },
    ],
    quest_rydell: [
        { told: [[4, 16370]], steps: [], at: 646 },
        { told: [[4, 16373]], steps: [], at: null, end: 'done' },
        /* the game puts him down as dead once the player has left him */
        { told: [[4, 16372], [4, 154]], steps: [], at: null, end: 'done' },
        { told: [[4, 16372], [4, 156]], steps: [], at: null, end: 'failed' },
    ],
    quest_doran: [
        { told: [[2, 16280]], steps: [], at: 697 },
        { told: [[2, 16280], [2, 211]], steps: ['door'], at: 697 },
        { told: [[2, 16281], [2, 211]], steps: ['door', 'duel'], at: null, end: 'done' },
        { told: [[2, 16283], [2, 211]], steps: ['door', 'duel'], at: null, end: 'done' },
    ],
};
const EACH = Object.entries(COURSES).flatMap(([id, stages]) => stages.map((stage, i): [string, number, Stage] => [id, i + 1, stage]));

describe('DES-59: the people to help', () => {
    it('has a course under test for each', () => expect(missions.map(m => m.id).sort()).toEqual(Object.keys(COURSES).sort()));

    it.each(EACH)('%s, stage %i: its steps, its place and its end', (id, _, { told, keys = [], near, steps, at, end }) => {
        const quest = questOf(id);
        const area = PERSON_PLACES.find(p => p.pinId === quest.pins?.[0]?.pinId)?.area ?? 0x01000000;
        const now = near === undefined ? stateOf({ told, keys }) : stateOf({ area, told, keys, characters: [{ entity: near, stand: [500, 0, 501, 0], team: 8 }] });
        expect((quest.steps ?? []).filter(s => evaluate(s.done, now, ctx(now)) === 'met').map(s => s.id)).toEqual(steps);
        /* a row done or failed sends the player nowhere: the app drops its place */
        const pin = findRowPin(quest.pins, now, ctx(now));
        const place = PERSON_PLACES.find(p => p.pinId === pin?.pinId);
        const gone = place?.hiddenWhen ? evaluate(place.hiddenWhen, now, ctx(now)) === 'met' : false;
        expect(gone || !place ? null : place.entity).toBe(at);
        expect(evaluate(quest.done, now, ctx(now)) === 'met').toBe(end === 'done');
        expect(quest.failed !== undefined && evaluate(quest.done, now, ctx(now)) !== 'met' && evaluate(quest.failed, now, ctx(now)) === 'met').toBe(end === 'failed');
    });

    it('opens no row in a game just begun, and each once its person is known', () => {
        const none = stateOf({});
        for (const m of missions) expect(m.revealWhen && evaluate(m.revealWhen, none, ctx(none)), m.id).toBe('unmet');
        /* the two whom Ref tells of once their world's first demon is beaten */
        for (const [id, flag] of [['quest_freke', 5123], ['quest_urbain', 4756]] as const) {
            const now = stateOf({ told: [[2, flag]] });
            expect(missions.filter(m => m.revealWhen && evaluate(m.revealWhen, now, ctx(now)) === 'met').map(m => m.id)).toEqual([id]);
        }
    });

    it('names nobody for a key alone, at the settings that hold back what isn’t found', () => {
        for (const key of ['mausoleum-key', 'iron-ring-of-keys', 'bloody-iron-key', 'prison-of-hope-special-key', 'copper-key', 'prison-of-hope-2f-w-cell-key']) {
            const now = stateOf({ keys: [key] });
            expect(evaluate({ has: key }, now, ctx(now)), key).toBe('met');
            for (const m of missions) {
                const reach = getMissionReach(m, now, ctx(now));
                expect(reach, `${key}: ${m.id}`).not.toBe('reached');
                const safe = m.revealWhen && evaluate(m.revealWhen, now, ctx(now));
                for (const level of ['found', 'left'] as const) expect(spoilerView(level, { found: FOUND[reach], ...(safe ? { safe } : {}), kind: 'title' }), `${key}: ${m.id}`).not.toBe('shown');
            }
        }
    });

    it('names in its title who it is about, and nobody else’s name in its words', () => {
        for (const m of missions) {
            const names = Object.values(DES_PEOPLE_NAMES).filter(n => n !== m.title);
            expect(names.length, m.id).toBe(Object.keys(DES_PEOPLE_NAMES).length - 1);
            const said = JSON.stringify([m.where, m.needsText, m.reward, m.detail, m.steps?.map(s => s.label)]);
            for (const name of names) expect(said, m.id).not.toContain(name.split(/,| of /)[0]);
        }
    });
});

describe('DES-60: the people of Missions on the Map', () => {
    it('are who the disc’s own numbers say, each in one place', () => {
        for (const { area, entity, person } of PERSON_PLACES) expect(DES_PEOPLE_HERE[area >>> 24]?.[entity], `${entity}`).toBe(person);
        expect(new Set(PERSON_PLACES.map(p => p.pinId)).size).toBe(PERSON_PLACES.length);
    });
    it('are named no sooner than their row, and drawn one place at a time', () => {
        for (const m of missions)
            for (const { pinId } of m.pins ?? []) {
                const place = PERSON_PLACES.find(p => p.pinId === pinId);
                expect(place?.revealWhen, pinId).toEqual(m.revealWhen);
            }
        const drawn = (flag: number) => {
            const now = stateOf({ told: [[2, flag]] });
            return PERSON_PLACES.filter(p => p.person === 'ostrava' && p.hiddenWhen && evaluate(p.hiddenWhen, now, ctx(now)) !== 'met').map(p => p.entity);
        };
        expect([16000, 16001, 16010, 16013, 16004].map(drawn)).toEqual([[624], [620], [621], [626], []]);
    });
});
