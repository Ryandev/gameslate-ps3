import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPlugin } from '@mabelguide/sdk/build';
import type { InputFile } from '@mabelguide/sdk';
import { AssetSandbox, InputSet, loadQuickJs, readPluginManifest } from '@mabelguide/sdk/host';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { board, colour, fakeChr, fakeFlver, fakeScreen, fakeTpf, flat } from './demons-souls/fixtures/fake-chr.js';
import { DES_KINDS } from './demons-souls/enemies.js';
import { fakeEffects, fakeNpcs } from './demons-souls/fixtures/fake-param.js';
import { ENEMY_FILES } from './demons-souls/tools/assets.js';
import { fakeBlock, inputFile, slab } from './demons-souls/fixtures/fake-disc.js';

/* This test isn't about the sandbox's time budgets: a clock that never moves (the core holds each budget). */
const stillClock = (): number => 0;
const BUILD_AND_SANDBOX_TIMEOUT_MS = 60_000;

/* The extractors as the core runs them: bundled, in the asset sandbox, on a hand-made disc's folders. */
let out = '';
beforeAll(async () => {
    out = fs.mkdtempSync(path.join(os.tmpdir(), 'ps3-assets-'));
    await buildPlugin({ srcDir: path.resolve(__dirname), outDir: out, testedWith: ['test'] });
}, BUILD_AND_SANDBOX_TIMEOUT_MS);
afterAll(() => fs.rmSync(out, { recursive: true, force: true }));

/* a sandbox given the files the patterns of the manifest's `which`th folder find among these */
async function sandboxOn(which: number, disc: readonly InputFile[]): Promise<AssetSandbox> {
    const read = readPluginManifest(out);
    if ('problem' in read) throw new Error(read.problem);
    const assetsFile = read.manifest.assets?.file;
    const input = read.manifest.games[0]?.inputs?.[which];
    if (assetsFile === undefined || !input) throw new Error('the manifest names no assets bundle or no such folder');
    const wanted = (input.files ?? []).map(p => new RegExp(`^${p.replaceAll('.', '\\.').replaceAll('*', '[^/]*')}$`));
    const folder = fs.mkdtempSync(path.join(out, 'disc-'));
    const files = disc.filter(f => wanted.some(w => w.test(f.name))).map(f => {
        const file = path.join(folder, f.name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, f.read(0, f.size));
        return file;
    });
    return new AssetSandbox(await loadQuickJs(), {
        name: 'ps3',
        code: fs.readFileSync(path.join(out, assetsFile), 'utf8'),
        inputs: new InputSet(files, folder),
        log: () => {},
        now: stillClock,
    });
}

it(
    'DES-18: lists and builds a map in the sandbox from the disc’s folder',
    async () => {
        const read = readPluginManifest(out);
        if ('problem' in read) throw new Error(read.problem);
        for (const folder of read.manifest.games[0]?.inputs?.[0]?.folders ?? []) expect(folder).toMatch(/^~\/.*\/PS3_GAME\/USRDIR\/map$/);
        /* a hall and a walk over it */
        const sandbox = await sandboxOn(0, fakeBlock('m02_01_00_00', [slab(0, 0, 40, 40, 0), slab(0, 30, 40, 36, 12)]));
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

it(
    'DES-50: paints a map in the sandbox from the disc’s level models and textures, found by the manifest’s patterns',
    async () => {
        const stone = { ...board('stone'), vertices: [[0, 0], [40, 0], [0, 40], [40, 40]].map(([x = 0, z = 0]) => ({ at: [x, 0, z] as const, normal: [0, 1, 0] as const })) };
        const level = [
            inputFile('m02_01_00_00/m1000b1.flver', fakeFlver([{ name: 'root' }], [stone])),
            inputFile('m02/m02_0000.tpf', fakeTpf([{ name: 'stone', width: 4, height: 4, data: flat(colour(20, 40, 20)) }])),
        ];
        const sandbox = await sandboxOn(0, [...fakeBlock('m02_01_00_00', [slab(0, 0, 40, 40, 0)], [{ model: 'n0' }, { model: 'm1000b1', type: 0 }]), ...level]);
        try {
            expect(sandbox.list('demons-souls', 'folder').assets.map(a => a.id)).toEqual(['map.boletarian-palace-2', 'painted.boletarian-palace-2']);
            const { outputs: [picture, ...more], binaries } = sandbox.build('demons-souls', 'painted.boletarian-palace-2');
            expect(more).toEqual([]);
            if (picture?.kind !== 'image') throw new Error('no picture');
            expect(picture).toMatchObject({ id: 'boletarian-palace-2.1', purpose: 'map' });
            const middle = (Math.floor(picture.height / 2) * picture.width + Math.floor(picture.width / 2)) * 4;
            expect(binaries[picture.pixels]?.[middle]).toBeGreaterThan(80);
        } finally {
            sandbox.dispose();
        }
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);

it(
    'DES-30, DES-31, DES-40: draws a demon, cuts the faces and lists the enemies in the sandbox, each from its own folder',
    async () => {
        const model = fakeFlver([{ name: 'root' }], [board('skin')]);
        const demon = inputFile('c5030/c5030.chrbnd', fakeChr(model, [{ name: 'skin', width: 4, height: 4, data: flat(colour(10, 20, 10)) }]));
        const screens = ['01', '03', '05', '06', '08', '09', '10', '13', '14', '15', '16'].map(n => inputFile(`${n}.tpf`, fakeScreen(n, () => colour(10, 20, 10))));
        const rows = DES_KINDS.flatMap(k => k.rows).map(row => [row, { level: 1 }] as const);
        const tables = [inputFile(ENEMY_FILES[0], fakeNpcs(rows)), inputFile(ENEMY_FILES[1], fakeEffects([[1, 1]]))];
        for (const [which, disc, asset, first] of [
            [1, [demon], 'pictures.demon-12', 'ref-demon-storm-king'],
            [2, screens, 'pictures.faces', 'the_maiden_in_black'],
            [3, tables, 'enemies', 'enemies'],
        ] as const) {
            const sandbox = await sandboxOn(which, disc);
            try {
                expect(sandbox.list('demons-souls', 'folder').assets.map(a => a.id)).toContain(asset);
                const { outputs } = sandbox.build('demons-souls', asset);
                expect(outputs[0]).toMatchObject({ kind: which === 3 ? 'notes' : 'image', id: first });
            } finally {
                sandbox.dispose();
            }
        }
    },
    BUILD_AND_SANDBOX_TIMEOUT_MS,
);
