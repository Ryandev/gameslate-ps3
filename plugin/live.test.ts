import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCatalogue } from '@gameslate/sdk';
import { buildPlugin } from '@gameslate/sdk/build';
import { inspectPlugin, loadQuickJs, readPluginManifest } from '@gameslate/sdk/host';
import { expect, it } from 'vitest';
import { fakeDesGuest, fakeDesMemory } from './demons-souls/fixtures/fake-des.js';

/*
 * Building the bundle and loading it in QuickJS took 4.1-4.4 s for gameslate-n64 at a load average
 * of 30-50, and ran past vitest's 5 s default twice at about 27 (2026-12-06): this test gets room
 * for its own work, not a raised global default.
 */
const BUILD_AND_SANDBOX_TIMEOUT_MS = 30_000;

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
        });
        if (typeof plugin === 'string') throw new Error(plugin);
        const memory = fakeDesMemory(
            fakeDesGuest({ area: 0x05010000, souls: 2, hp: [549, 659], stamina: [73, 95] }),
        );
        const state = plugin.live.sources[0]?.createSession(memory)?.poll();
        /* only what evidence.ts tracks: souls, HP and stamina; MP and the stats stay out */
        expect(state).toMatchObject({ phase: 'in_stage', locationId: 'valley-of-defilement' });
        expect(state?.counters).toEqual({ souls: 2, hp: 549, hpMax: 659, stamina: 73, staminaMax: 95 });
        /* the pack contract: every condition, slot and counter names something the catalogue has */
        for (const pack of plugin.live.packs) expect(checkCatalogue(pack.catalogue)).toEqual([]);
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);
