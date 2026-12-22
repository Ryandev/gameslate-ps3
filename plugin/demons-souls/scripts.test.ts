import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import type { DesBoss } from './manual-text.js';
import { DEMON_FLAG } from './addresses.js';

/*
 * DEMON_FLAG copies flag ids from the game's own scripts (data-licensing.md: a table of what a
 * flag means is committed with a test gated on the player's files that checks the copy). Set
 * DES_SCRIPTS to the disc's PS3_GAME/USRDIR/script folder (on the PC, or a copy of it) to run it.
 */
const SCRIPTS = process.env.DES_SCRIPTS;

/* the area script whose block clear sets each demon's flag (README, Verification) */
const SETTER: Readonly<Record<DesBoss, string>> = {
    phalanx: 'm02_00_00_00',
    'tower-knight': 'm02_01_00_00',
    penetrator: 'm02_02_00_00',
    adjudicator: 'm03_01_00_00',
    'old-hero': 'm03_02_00_00',
    'storm-king': 'm03_03_00_00',
    'fools-idol': 'm04_00_00_00',
    maneater: 'm04_01_00_00',
    'old-monk': 'm04_02_00_00',
    leechmonger: 'm05_00_00_00',
    'dirty-colossus': 'm05_01_00_00',
    'maiden-astraea': 'm05_02_00_00',
    'armor-spider': 'm06_00_00_00',
    flamelurker: 'm06_01_00_00',
    'dragon-god': 'm06_02_00_00',
};
/* the palace's last demon: counted by the game, left out of the manual on purpose (manual.ts) */
const PALACE_LAST = 4480;

function script(name: string): string {
    return fs.readFileSync(path.join(SCRIPTS ?? '', `${name}.lua`), 'latin1');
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

    it.each(Object.entries(SETTER))('%s: its area script sets its flag', (boss, file) => {
        const flag = Object.entries(DEMON_FLAG).find(([b]) => b === boss)?.[1];
        expect(flag).toBeDefined();
        expect(script(file)).toMatch(new RegExp(`SetEventFlag\\(\\s*${flag}\\s*,\\s*(1|true)\\s*\\)`));
    });
});
