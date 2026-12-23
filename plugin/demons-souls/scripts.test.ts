import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import type { DesBoss } from './manual-text.js';
import { DEMON_FLAG } from './addresses.js';
import { PART_DEMON } from './archstones.js';
import { blockFile } from './tools/assets.js';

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
