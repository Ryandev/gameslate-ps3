import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import type { DesBoss } from './manual-text.js';
import { DEMON_FLAG } from './addresses.js';
import { PART_DEMON } from './archstones.js';
import { loadPart } from './fixtures/lua-init.js';
import { blockFile } from './tools/assets.js';
import { PART_WAYS, type Opened, type Way } from './ways.js';

/*
 * DEMON_FLAG copies flag ids from the game's own scripts (data-licensing.md: a table of what a
 * flag means is committed with a test gated on the player's files that checks the copy). Set
 * DES_SCRIPTS to the disc's PS3_GAME/USRDIR/script folder (on the PC, or a copy of it) to run it.
 */
const SCRIPTS = process.env.DES_SCRIPTS;

/* the area script whose block clear sets each demon's flag (README, Verification) */
const SETTER: ReadonlyArray<readonly [DesBoss, string]> = [...PART_DEMON].map(([area, boss]) => [boss, blockFile(area)]);
/* the palace's last demon: counted by the game, left out of the manual on purpose (manual.ts) */
const PALACE_LAST = 4480;

function script(name: string): string {
    return new TextDecoder('shift_jis').decode(fs.readFileSync(path.join(SCRIPTS ?? '', `${name}.lua`)));
}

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
/* what the rest of a load goes by: Phalanx's fog is only put there once the main gate is up; the hero's door is shut
 * again on every load until they are beaten; Latria's scene of the machine, once seen, isn't played again */
const SETTLED: ReadonlyMap<string, readonly number[]> = new Map([
    ['2000000-1999', [0]],
    ['2000000-1995', [0]],
    ['3020000-1408', [DEMON_FLAG['old-hero']]],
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
