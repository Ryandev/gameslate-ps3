import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import type { DesBoss } from './manual-text.js';
import { DEMON_FLAG, WORLD_FLAG_COUNT } from './addresses.js';
import { PART_DEMON } from './archstones.js';
import { PART_BOSSES } from './bosses.js';
import { FIGHT_BEGUN } from './fights.js';
import { loadPart } from './fixtures/lua-init.js';
import { DES_BLOCKS, worldOf } from './places.js';
import { WORLD_VISITED } from './reach.js';
import { NOT_IN_NEXUS, STORY_MARKS } from './story-marks.js';
import { blockFile } from './tools/assets.js';
import { FALSE_WALLS, PART_WAYS, type Opened, type Way } from './ways.js';

/*
 * DEMON_FLAG copies flag ids from the game's own scripts (data-licensing.md: a table of what a
 * flag means is committed with a test gated on the player's files that checks the copy). Set
 * DES_SCRIPTS to the disc's PS3_GAME/USRDIR/script folder (on the PC, or a copy of it) to run it.
 */
const SCRIPTS = process.env.DES_SCRIPTS;

/* the area script whose block clear sets each demon's flag (README, Verification) */
const SETTER: ReadonlyArray<readonly [DesBoss, string]> = [...PART_DEMON].map(([area, boss]) => [boss, blockFile(area)]);
/* the numbers the scripts call players by */
const PLAYERS_FROM = 10_000;
/* the palace's last demon: counted by the game, left out of the manual on purpose (manual.ts) */
const PALACE_LAST = 4480;

function script(name: string): string {
    return new TextDecoder('shift_jis').decode(fs.readFileSync(path.join(SCRIPTS ?? '', `${name}.lua`)));
}

describe.runIf(SCRIPTS)("DES-37: the walls that aren't there against the disc's scripts", () => {
    it('lists every one the scripts have break when struck, and no other', () => {
        const found = DES_BLOCKS.flatMap(({ area }) => {
            const lua = script(blockFile(area));
            /* the scripts head each such event with its number and what it is, a "magic wall" */
            const events = new Set([...lua.matchAll(/^--\D*(\d+)\D*\u9b54\u6cd5\u58c1/gm)].map(m => m[1]));
            return [...lua.matchAll(/OnObjectDestroy\(\s*(\d+)\s*,\s*(\d+)/g)].flatMap(([, event, object]) => (events.has(event) ? [[area, Number(object)]] : []));
        });
        expect(found).toEqual([...FALSE_WALLS].flatMap(([area, ids]) => ids.map(id => [area, id])));
    });
});

describe.runIf(SCRIPTS)("DES-39: the bosses against the disc's scripts", () => {
    it('lists every character a script gives the long health bar, and no other', () => {
        const found = DES_BLOCKS.flatMap(({ area }) => {
            /* one part keeps some of its fight in a script of its own; a player in a boss's place has no number of the map's */
            const beside = `${blockFile(area)}_eventboss`;
            const lua = [blockFile(area), ...(fs.existsSync(path.join(SCRIPTS ?? '', `${beside}.lua`)) ? [beside] : [])].map(script).join('\n');
            const ids = [...lua.matchAll(/^[^-\n]*SetBossGauge\(\s*(\d+)\s*,/gm)].map(m => Number(m[1])).filter(id => id < PLAYERS_FROM);
            return ids.length > 0 ? [[area, [...new Set(ids)]]] : [];
        });
        expect(found.sort()).toEqual([...PART_BOSSES].sort());
    });
});

describe.runIf(SCRIPTS)("DES-44: a fight's flags against the disc's scripts", () => {
    const code = (area: number) => script(blockFile(area)).replace(/--.*/g, '');
    const each = [...PART_DEMON].flatMap(([area, boss]) => FIGHT_BEGUN[boss].flags.map(flag => ({ boss, area, flag })));
    it.each(each)('$boss: its part’s script sets flag $flag in play, never as the part loads', ({ area, flag }) => {
        expect(code(area)).toMatch(new RegExp(`SetEventFlag\\(\\s*${flag}\\s*,\\s*(1|true)\\s*\\)`));
        for (const tendency of [false, true]) expect(loadPart(script(blockFile(area)), [], tendency).flags.has(flag)).toBe(false);
    });
    it.each(each)('$boss: no other part that shares flag $flag sets it', ({ area, flag }) => {
        const sharing = DES_BLOCKS.filter(b => b.area !== area && (flag >= WORLD_FLAG_COUNT || worldOf(b.area) === worldOf(area)));
        const setters = sharing.filter(b => new RegExp(`SetEventFlag\\(\\s*${flag}\\s*,\\s*(1|true)\\s*\\)`).test(code(b.area)));
        expect(setters.map(b => blockFile(b.area))).toEqual([]);
    });
    it.each([...PART_DEMON])('part %i: a load takes back the flag of a fight not kept, and leaves one that is', (area, boss) => {
        const { flags, kept } = FIGHT_BEGUN[boss];
        const [first = 0, ...rest] = flags;
        const after = loadPart(script(blockFile(area)), flags, false).flags;
        expect(after.has(first)).toBe(kept);
        for (const flag of rest) expect(after.has(flag)).toBe(true);
    });
});

describe.runIf(SCRIPTS)("DES-46: the worlds been to against the disc's scripts", () => {
    it('is set by every part of the world as it loads, and by no other', () => {
        for (const { area } of DES_BLOCKS) {
            const loaded = loadPart(script(blockFile(area)), [], false).flags;
            const own = WORLD_VISITED.get(worldOf(area));
            expect([...WORLD_VISITED.values()].filter(f => loaded.has(f)), blockFile(area)).toEqual(own === undefined ? [] : [own]);
        }
    });
});

/* a person's state is one flag of a run, set through a function told its number: the script names each by its number, in a
 * constant or in the heading of the function that brings it */
const declares = (lua: string, flag: number): boolean => new RegExp(`^[A-Z_0-9]+_STATE_[A-Z_0-9]+\\s*=\\s*${flag}\\s*;|^\\s*--.*\\u72b6\\u614b\\D*${flag}\\s*$`, 'm').test(lua);
const sets = (lua: string, flag: number): boolean => new RegExp(`^[^-\\n]*SetEventFlag\\(\\s*${flag}\\s*,\\s*(1|true)\\s*\\)`, 'm').test(lua);
const TELLING = Object.entries(STORY_MARKS).flatMap(([mark, { world, any }]) => any.map(flag => ({ mark, world, flag })));

describe.runIf(SCRIPTS)("DES-55: how far the story has got, against the disc's scripts", () => {
    it.each(TELLING)('$mark: a script of world $world sets flag $flag, or names a person’s state by it', ({ world, flag }) => {
        const own = DES_BLOCKS.filter(b => worldOf(b.area) === world).map(b => script(blockFile(b.area)));
        expect(own.some(lua => sets(lua, flag) || (flag >= WORLD_FLAG_COUNT && declares(lua, flag)))).toBe(true);
    });
    it.each(Object.entries(NOT_IN_NEXUS))('%s: the Nexus writes flag %i both ways', (_, flag) => {
        const lua = script(blockFile(0x01000000));
        expect(sets(lua, flag)).toBe(true);
        expect(lua).toMatch(new RegExp(`^[^-\\n]*SetEventFlag\\(\\s*${flag}\\s*,\\s*(0|false)\\s*\\)`, 'm'));
    });
});

describe.runIf(SCRIPTS)("DES-14: the demons' flags against the disc's scripts", () => {
    it("lists the same flags as the game's own count of demons beaten", () => {
        const list = /boss_actionId_list\s*=\s*\{([^}]*)\}/.exec(script('global_event'));
        expect(list).not.toBeNull();
        const counted = [...(list?.[1] ?? '').matchAll(/\b\d+\b/g)].map(m => Number(m[0]));
        expect([...counted].sort((a, b) => a - b)).toEqual(
            [...Object.values(DEMON_FLAG), PALACE_LAST].sort((a, b) => a - b),
        );
    });

    it.each(SETTER)('%s: its area script sets its flag', (boss, file) => {
        const flag = Object.entries(DEMON_FLAG).find(([b]) => b === boss)?.[1];
        expect(flag).toBeDefined();
        expect(script(file)).toMatch(new RegExp(`SetEventFlag\\(\\s*${flag}\\s*,\\s*(1|true)\\s*\\)`));
    });

    /* DES-25: the numbered archstone is drawn when the script finds the demon beaten or it falls, and hidden when it finds it alive */
    it.each(SETTER)('%s: its area script draws the archstone it leaves, and hides it before', (_, file) => {
        /* a world's parts count up from 0 in their files' names, and their stones' numbers from 1975 (archstones.ts) */
        const stone = 1975 + Number(file.slice(4, 6));
        for (const drawn of ['true', 'false']) expect(script(file)).toMatch(new RegExp(`SetDrawEnable\\(\\s*${stone}\\s*,\\s*${drawn}\\s*\\)`));
    });
});

/* the last part of the Valley takes its fog away by a flag beside its demon's, set by the same death */
const FOG_FLAG: Readonly<Partial<Record<DesBoss, number>>> = { 'maiden-astraea': 5889 };
const flagOfDemon = (area: number): number => {
    const boss = PART_DEMON.get(area);
    if (!boss) throw new Error('no demon');
    return FOG_FLAG[boss] ?? DEMON_FLAG[boss];
};
const flagsOf = (area: number, o: Opened): number[] => {
    if (o === 'demon') return [flagOfDemon(area)];
    if ('set' in o) return [o.set];
    if ('clear' in o) return [o.clear];
    return ('any' in o ? o.any : o.all).flatMap(one => flagsOf(area, one));
};
const claims = (area: number, o: Opened, flags: ReadonlySet<number>): boolean => {
    if (o === 'demon') return flags.has(flagOfDemon(area));
    if ('set' in o) return flags.has(o.set);
    if ('clear' in o) return !flags.has(o.clear);
    return 'any' in o ? o.any.some(one => claims(area, one, flags)) : o.all.every(one => claims(area, one, flags));
};
/* what the rest of a load goes by: Phalanx's fog is only put there once the main gate is up; the hero's door goes by
 * their fight's opening scene, always seen by their death; Latria's scene of the machine, once seen, isn't played again */
const SETTLED: ReadonlyMap<string, readonly number[]> = new Map([
    ['2000000-1999', [0]],
    ['2000000-1995', [0]],
    ['3020000-1408', [1108]],
    ['4000000-1100', [353]],
]);
/* an object stands open, or pulled, at the end of its first animation; Latria's machine is off at its fourth */
const OPEN_POSE: ReadonlyMap<string, number> = new Map([['4000000-1100', 4]]);
const STATED = [...PART_WAYS].flatMap(([area, { ways }]) =>
    ways.flatMap((way): Array<{ name: string; area: number; object: number; way: Way; opened: Opened }> =>
        way.opened && 'object' in way.at ? [{ name: `${blockFile(area)} ${way.at.object}`, area, object: way.at.object, way, opened: way.opened }] : [],
    ),
);

describe.runIf(SCRIPTS)('DES-33: when a way is open, against the disc’s scripts', () => {
    it('has every way with a state in the run below', () =>
        expect(STATED).toHaveLength([...PART_WAYS.values()].flatMap(p => p.ways).filter(w => w.opened).length));

    /* the part's own load, run on every mix of the way's flags: the object must stand open, or be gone, exactly when the pin would say so */
    it.each(STATED)('$name: the load leaves it open exactly when its pin says so', ({ area, object, way, opened }) => {
        const text = script(blockFile(area));
        const flags = [...new Set(flagsOf(area, opened))];
        const seen = SETTLED.get(`${area.toString(16)}-${object}`) ?? [];
        const seenOpen = new Set<boolean>();
        for (let mix = 0; mix < 2 ** flags.length; mix++)
            for (const tendency of [false, true]) {
                const load = loadPart(text, [...seen, ...flags.filter((_, i) => (mix >> i) & 1)], tendency);
                const isOpen = way.kind === 'fog' ? load.gone.has(object) : load.pose.get(object) === (OPEN_POSE.get(`${area.toString(16)}-${object}`) ?? 1);
                expect(isOpen, `${flags.join()} mix ${mix}`).toBe(claims(area, opened, load.flags));
                seenOpen.add(isOpen);
            }
        expect(seenOpen).toEqual(new Set([false, true]));
    });

    /* a flag a load clears says something of the moment, not of the way: the hero's opening scene sets one with the door behind them shut.
     * The palace's gate that goes by the world's tendency alone is cleared, then set, by the load itself */
    it.each(STATED.filter(s => s.name !== 'm02_00_00_00 1040'))('$name: no load clears its flags', ({ area, opened }) => {
        for (const flag of flagsOf(area, opened)) expect(script(blockFile(area))).not.toMatch(new RegExp(`^[^-\\n]*SingleReset\\(\\s*proxy\\s*,\\s*${flag}\\s*\\)`, 'm'));
    });

    it('has nothing where a way will be until its flag puts it there', () => {
        const later = STATED.filter(({ way }) => way.placedBy !== undefined);
        expect(later.map(l => l.object)).toEqual([1999, 1995]);
        for (const { area, object, way } of later) {
            const load = (flags: readonly number[]) => loadPart(script(blockFile(area)), flags, false).gone.has(object);
            expect([load([]), load([way.placedBy ?? -1])]).toEqual([true, false]);
        }
    });

    it.each(STATED)('$name: play sets each of its flags', ({ area, opened }) => {
        /* some of Latria's by one function for all, told the flag */
        for (const flag of flagsOf(area, opened))
            expect(script(blockFile(area))).toMatch(new RegExp(`^[^-\\n]*(SetEventFlag\\(\\s*${flag}\\s*,\\s*(1|true)\\s*\\)|function OnEvent_${flag}\\(.*EventOpenDoor\\(proxy, param, ${flag},)`, 'm'));
    });

    it('takes the Maiden’s fog away at the death that sets her own flag', () => {
        for (const flag of [DEMON_FLAG['maiden-astraea'], 5889])
            expect(script('m05_02_00_00')).toMatch(new RegExp(`OnCharacterDead\\(\\s*${flag}\\s*,\\s*824\\s*,`));
    });
});
