import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCatalogue, progressCountProblems, spoilerProblems } from '@mabelguide/sdk';
import { buildPlugin } from '@mabelguide/sdk/build';
import { inspectPlugin, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import { expect, it } from 'vitest';
import { fakeDesGuest, fakeDesMemory } from './demons-souls/fixtures/fake-des.js';

/*
 * Building the bundle and loading it in QuickJS took 4.1-4.4 s for mabelguide-n64 at a load average
 * of 30-50, and ran past vitest's 5 s default twice at about 27 (2026-12-06): this test gets room
 * for its own work, not a raised global default.
 */
const BUILD_AND_SANDBOX_TIMEOUT_MS = 30_000;
/*
 * A clock that never moves: this test isn't about the sandbox's time budgets, and on the real
 * clock a load or poll slow on a loaded machine was cut off as over its budget (2026-12-18).
 * The core holds each budget with its own test. The plugin's code here must end by itself.
 */
const stillClock = (): number => 0;

/* The plugin as the core runs it: built, checked and loaded in the core's own sandbox. */
it(
    "DES-01, DES-02, DES-03: reads Demon's Souls in the sandbox",
    async () => {
        const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ps3-'));
        await buildPlugin({
            srcDir: path.resolve(__dirname),
            outDir: out,
            testedWith: ['test'],
        });
        const read = readPluginManifest(out);
        if ('problem' in read) throw new Error(read.problem);
        const plugin = inspectPlugin(await loadQuickJs(), out, read.manifest, {
            coreVersion: 'test',
            log: () => {},
            now: stillClock,
        });
        if (typeof plugin === 'string') throw new Error(plugin);
        const memory = fakeDesMemory(
            fakeDesGuest({
                area: 0x05010000,
                souls: 2,
                hp: [549, 659],
                mp: [21, 57],
                stamina: [73, 95],
                stats: [16, 9, 12, 14, 11, 8, 10, 13],
                stand: [6, 50, -20, Math.PI / 2],
                tendency: [200, [0, -120, 200, 200, 200, 200, 0]],
            }),
        );
        const state = plugin.live.sources[0]?.createSession(memory)?.poll();
        /* only what evidence.ts tracks: the character's own tendency stays out */
        expect(state).toMatchObject({
            phase: 'in_stage',
            locationId: 'valley-of-defilement-2',
            position: { x: 6, y: 50, z: -20 },
        });
        expect(state?.position?.headingDeg).toBeCloseTo(270, 3);
        expect(state?.counters).toEqual({
            souls: 2,
            hp: 549,
            hpMax: 659,
            mp: 21,
            mpMax: 57,
            stamina: 73,
            staminaMax: 95,
            vitality: 16,
            intelligence: 9,
            endurance: 12,
            strength: 14,
            dexterity: 11,
            magic: 8,
            faith: 10,
            luck: 13,
            soulLevel: 13,
            expStep: 1238,
            expToNext: 1236,
            palaceTendency: -1,
            shrineTendency: 2,
            latriaTendency: 2,
            valleyTendency: 2,
            stonefangTendency: 2,
        });
        /* the pack contract: every condition, slot and counter names something the catalogue has */
        for (const pack of plugin.live.packs) expect(checkCatalogue(pack.catalogue)).toEqual([]);
        /* always-drawn text (a chip, a title) names nothing the pack gates with revealWhen: the
         * core's spoiler level would hold the gated thing back and the text would give it away */
        for (const pack of plugin.live.packs) expect(spoilerProblems(pack.catalogue)).toEqual([]);
        /* design rule 12: a count toward a whole opens the checklist of what's left */
        for (const pack of plugin.live.packs) expect(progressCountProblems(pack.catalogue)).toEqual([]);
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);
