import type { AssetList, AssetOutput, InputFile } from '@gameslate/sdk';
import type { AssetExtractor } from '@gameslate/sdk/plugin';
import { archstoneOf } from '../archstones.js';
import { DES_BLOCKS, type DesBlock } from '../places.js';
import { isTreasureFlag, takenWhen } from '../treasures.js';
import { PART_OBJECT, readFloor, readMsb, readTreasures, type Triangle } from './files.js';
import { aboveTheDrop } from './floors.js';
import { archstonePin, blockMap, treasurePin, MAP_HYSTERESIS_MS, VIEW_H, VIEW_W } from './maps.js';

/*
 * Demon's Souls' maps, built in the core's sandbox from the player's own disc: one asset a block, from
 * what the block places (`mapstudio/<block>.msb`) and its walkable floor (`<block>/<block>.nvmbnd`).
 * Nothing here is committed: the drawings and their frames are the disc's (data-licensing.md).
 */

const MAP = 'map.';
export const NEXUS_ID = 'the-nexus';

/** A block's name on the disc: its area word's bytes, `m02_01_00_00`. */
export const blockFile = (area: number): string =>
    `m${[24, 16, 8, 0].map(shift => String((area >>> shift) & 0xff).padStart(2, '0')).join('_')}`;

/* the last folder and the name, as the manifest's patterns hand a file */
const find = (inputs: readonly InputFile[], name: string): InputFile | undefined => inputs.find(f => f.name.toLowerCase() === name);

function filesOf(block: DesBlock, inputs: readonly InputFile[]): { msb: InputFile; nvm: InputFile } | undefined {
    const name = blockFile(block.area);
    const [msb, nvm] = [find(inputs, `mapstudio/${name}.msb`), find(inputs, `${name}/${name}.nvmbnd`)];
    return msb && nvm ? { msb, nvm } : undefined;
}

/** The ground a block's map draws: the Nexus's is its hall and the galleries over it (DES-22). */
export const drawnFloor = (block: DesBlock, floor: readonly Triangle[]): readonly Triangle[] => (block.id === NEXUS_ID ? aboveTheDrop(floor) : floor);

function buildBlock(block: DesBlock, inputs: readonly InputFile[]): AssetOutput[] {
    const files = filesOf(block, inputs);
    if (!files) throw new Error(`${block.name}: no ${blockFile(block.area)} among ${inputs.length} files`);
    const read = (f: InputFile): Uint8Array => f.read(0, f.size);
    const msb = read(files.msb);
    const treasures = readTreasures(msb)
        .filter(t => isTreasureFlag(t.id))
        .map(({ position, id }) => treasurePin(id, position, takenWhen(block.area, id)));
    const archstones = readMsb(msb).flatMap(part => {
        const stone = part.type === PART_OBJECT ? archstoneOf(block.area, part) : undefined;
        return stone ? [archstonePin(stone, part.position)] : [];
    });
    const map = blockMap(block.id, block.name, drawnFloor(block, readFloor(msb, read(files.nvm))), [...treasures, ...archstones]);
    return [
        ...map.drawings.map(({ id, drawing }): AssetOutput => ({ kind: 'floorplan', id, drawing })),
        {
            kind: 'location',
            id: block.id,
            location: {
                name: block.name,
                levels: [...block.levels],
                map: { viewBox: [VIEW_W, VIEW_H], hysteresisMs: MAP_HYSTERESIS_MS, layers: map.layers },
            },
        },
    ];
}

export function desExtractor(): AssetExtractor {
    return {
        listAssets(inputs: readonly InputFile[]): AssetList {
            const found = DES_BLOCKS.filter(b => filesOf(b, inputs));
            if (found.length === 0)
                return { assets: [], notes: ["no Demon's Souls map files here: the folder is the unpacked disc's PS3_GAME/USRDIR/map"] };
            return {
                assets: found.map(b => ({ id: `${MAP}${b.id}`, label: `Map: ${b.name}`, locations: [b.id] })),
                notes: DES_BLOCKS.filter(b => !found.includes(b)).map(b => `${b.name}: its files are missing, so no map`),
            };
        },
        buildAsset(id: string, inputs: readonly InputFile[]): AssetOutput[] {
            const block = DES_BLOCKS.find(b => `${MAP}${b.id}` === id);
            if (!block) throw new Error(`no asset ${id}`);
            return buildBlock(block, inputs);
        },
    };
}
