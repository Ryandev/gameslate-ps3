import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPlugin } from '@gameslate/sdk/build';
import { AssetSandbox, InputSet, loadQuickJs, readPluginManifest } from '@gameslate/sdk/host';
import { expect, it } from 'vitest';
import { fakeBlock, slab } from './demons-souls/fixtures/fake-disc.js';

/* This test isn't about the sandbox's time budgets: a clock that never moves (the core holds each budget). */
const stillClock = (): number => 0;
const BUILD_AND_SANDBOX_TIMEOUT_MS = 60_000;

/* The extractor as the core runs it: bundled, in the asset sandbox, on a hand-made disc folder. */
it(
    'DES-18: lists and builds a map in the sandbox from the disc’s folder',
    async () => {
        const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ps3-assets-'));
        await buildPlugin({ srcDir: path.resolve(__dirname), outDir: out, testedWith: ['test'] });
        const read = readPluginManifest(out);
        if ('problem' in read) throw new Error(read.problem);
        const assetsFile = read.manifest.assets?.file;
        if (assetsFile === undefined) throw new Error('the build made no assets bundle');

        /* the files the manifest's own patterns find in the disc's folder */
        const input = read.manifest.games[0]?.inputs?.[0];
        if (!input) throw new Error('the manifest names no files');
        for (const folder of input.folders ?? []) expect(folder).toMatch(/^~\/.*\/PS3_GAME\/USRDIR\/map$/);
        const wanted = (input.files ?? []).map(p => new RegExp(`^${p.replaceAll('.', '\\.').replaceAll('*', '[^/]*')}$`));

        /* a hall and a walk over it */
        const gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ps3-disc-'));
        const files = fakeBlock('m02_01_00_00', [slab(0, 0, 40, 40, 0), slab(0, 30, 40, 36, 12)]).filter(f => wanted.some(w => w.test(f.name))).map(f => {
            const file = path.join(gameDir, f.name);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, f.read(0, f.size));
            return file;
        });
        const sandbox = new AssetSandbox(await loadQuickJs(), {
            name: 'ps3',
            code: fs.readFileSync(path.join(out, assetsFile), 'utf8'),
            inputs: new InputSet(files, gameDir),
            log: () => {},
            now: stillClock,
        });
        try {
            expect(sandbox.games()).toEqual(['demons-souls']);
            expect(sandbox.list('demons-souls', 'folder').assets.map(a => a.id)).toEqual(['map.boletarian-palace-2']);
            const { outputs } = sandbox.build('demons-souls', 'map.boletarian-palace-2');
            expect(outputs.map(o => `${o.kind} ${o.id}`)).toEqual([
                'floorplan boletarian-palace-2.1',
                'floorplan boletarian-palace-2.2',
                'location boletarian-palace-2',
            ]);
        } finally {
            sandbox.dispose();
        }
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);
