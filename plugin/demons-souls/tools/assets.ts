import { actorLabelToSlug, type AssetList, type AssetOutput, type InputFile, type MapLandmark } from '@mabelguide/sdk';
import type { AssetExtractor } from '@mabelguide/sdk/plugin';
import { archstoneOf } from '../archstones.js';
import { ENEMIES_ASSET } from '../enemies.js';
import { DES_BOSSES } from '../manual.js';
import { DES_PEOPLE_NAMES, type PersonId } from '../people.js';
import { DES_BLOCKS, worldOf, type DesBlock } from '../places.js';
import { demonModels, demonPictureId, enemyPictureId, DEMON_PICTURES, FACE_PICTURES, PERSON_PICTURES, personPictureId, type ScreenPicture } from '../ref-pictures.js';
import { DES_SCREEN_PICTURE_ID } from '../on-screen-text.js';
import { isTreasureFlag, takenWhen } from '../treasures.js';
import { NEXUS, NEXUS_STONES } from '../nexus.js';
import { PERSON_PLACES, STEP_SPOTS, wayPinId } from '../step-places.js';
import { FALSE_WALLS, PART_WAYS, absentWhen, openedWhen, type Spot } from '../ways.js';
import { isCollision, readCollision, type Collision, type Side } from './collision.js';
import { enemyNotes } from './enemies.js';
import { PART_CHARACTER, PART_OBJECT, PART_PIECE, readFloor, readMsb, readRegions, readTreasures, type MsbPart, type Triangle, type Vec3 } from './files.js';
import { aboveTheDrop } from './floors.js';
import { demonStill, FACE_SIDE, imageOutput, modelFile, screenFile, wholeOf } from './pictures.js';
import { screenPicture } from './screens.js';
import { SCREEN_FILE, screenDrawn } from './on-screen.js';
import { archivesOf } from './level-textures.js';
import { levelPictures } from './painted.js';
import { groundUnder } from './spot-ground.js';
import { STILL_HEIGHT, STILL_WIDTH } from './still.js';
import { archstonePin, blockMap, groundOf, nexusStonePin, personPin, seenFromHall, stepSpotPin, treasurePin, wayPin, type LadderEnds, MAP_HYSTERESIS_MS, VIEW_H, VIEW_W } from './maps.js';

/*
 * Demon's Souls' maps and pictures, built in the core's sandbox from the player's own disc. A map is one asset a
 * block, from what the block places (`mapstudio/<block>.msb`) and its walkable floor (`<block>/<block>.nvmbnd`).
 * Ref's demons are drawn from their models (`chr`), one asset each; its people and the faces of the
 * Map's dots are cut from the loading screens (`menu`). Ref's list of enemies takes its numbers from the disc's
 * tables (`param`). The four folders are four sources, as a
 * manifest's pattern reaches one folder down: each lists what it can build.
 * Nothing here is committed: the drawings, their frames and the pictures are the disc's (data-licensing.md).
 */

const MAP = 'map.';
const PAINTED = 'painted.';
export const NEXUS_ID = 'the-nexus';
const ENEMIES_LABEL = 'Ref: enemies';

/** A block's name on the disc: its area word's bytes, `m02_01_00_00`. */
export const blockFile = (area: number): string =>
    `m${[24, 16, 8, 0].map(shift => String((area >>> shift) & 0xff).padStart(2, '0')).join('_')}`;

/* the last folder and the name, as the manifest's patterns hand a file */
const find = (inputs: readonly InputFile[], name: string): InputFile | undefined => inputs.find(f => f.name.toLowerCase() === name);

function filesOf(block: DesBlock, inputs: readonly InputFile[]): { msb: InputFile; nvm: InputFile; hkx: InputFile | undefined } | undefined {
    const name = blockFile(block.area);
    const [msb, nvm] = [find(inputs, `mapstudio/${name}.msb`), find(inputs, `${name}/${name}.nvmbnd`)];
    return msb && nvm ? { msb, nvm, hkx: find(inputs, `${name}/${name}.hkxfilebnd`) } : undefined;
}

/** The ground a block's map draws: the Nexus's is its hall and the galleries over it (DES-22). */
export const drawnFloor = (block: DesBlock, floor: readonly Triangle[]): readonly Triangle[] => (block.id === NEXUS_ID ? aboveTheDrop(floor) : floor);

/** The pins of a part's ways, and its ladders' ends, where its files place them. One they don't place is an error: the
 * numbers are this disc's. */
function waysOf(area: number, parts: readonly MsbPart[], msb: Uint8Array): { pins: MapLandmark[]; ladders: LadderEnds[] } {
    const part = PART_WAYS.get(area);
    if (!part) return { pins: [], ladders: [] };
    const regions = readRegions(msb);
    const only = (what: string, [at, ...more]: readonly Vec3[]): Vec3 => {
        if (!at || more.length > 0) throw new Error(`${blockFile(area)}: ${what} is placed ${at ? more.length + 1 : 0} times`);
        return at;
    };
    const region = (id: number): Vec3 => only(`region ${id}`, regions.get(id) ?? []);
    const object = (id: number): Vec3 => only(`object ${id}`, parts.filter(p => p.type === PART_OBJECT && p.id === id).map(p => p.position));
    const spot = (at: Spot) => ('object' in at ? { key: `${at.object}`, place: object(at.object) } : { key: `r${at.region}`, place: region(at.region) });
    const prefix = `way-${area.toString(16)}`;
    return {
        pins: part.ways.map(way => {
            const { kind, label, at, opened } = way;
            const { key, place } = spot(at);
            return wayPin({ id: wayPinId(area, key), kind, label, opened: opened && openedWhen(area, opened), hiddenWhen: absentWhen(area, way) }, place);
        }),
        ladders: part.ladders.map(({ top, bottom }) => ({ id: `${prefix}-r${bottom}`, top: region(top), bottom: region(bottom) })),
    };
}

/* what both a block's outline and its picture are laid out by, so one lies on the other */
interface Laid {
    readonly msb: Uint8Array;
    readonly parts: readonly MsbPart[];
    readonly floor: readonly Triangle[];
    readonly pins: readonly MapLandmark[];
    readonly ladders: readonly LadderEnds[];
    readonly hkx: InputFile | undefined;
}

/* the ground the walkable floor lacks where something is pinned (DES-61) */
function groundAt(block: DesBlock, walked: readonly Triangle[], pins: readonly MapLandmark[], { msb, parts, hkx }: Pick<Laid, 'msb' | 'parts' | 'hkx'>): Triangle[] {
    if (!hkx || !isCollision(hkx)) return [];
    try {
        return groundUnder(walked, pins.map(p => p.world), { msb, hkx }, falseWalls(block, parts));
    } catch {
        /* recovers: as where the file is missing, the map has the walkable floor alone (`collisionBy`) */
        return [];
    }
}

function laidOut(block: DesBlock, inputs: readonly InputFile[]): Laid {
    const files = filesOf(block, inputs);
    if (!files) throw new Error(`${block.name}: no ${blockFile(block.area)} among ${inputs.length} files`);
    const msb = wholeOf(files.msb);
    const treasures = readTreasures(msb)
        .filter(t => isTreasureFlag(t.id))
        .map(({ position, id }) => treasurePin(id, position, takenWhen(block.area, id)));
    const parts = readMsb(msb);
    const archstones = parts.flatMap(part => {
        const stone = part.type === PART_OBJECT ? archstoneOf(block.area, part) : undefined;
        return stone ? [archstonePin(stone, part.position)] : [];
    });
    const { pins, ladders } = waysOf(block.area, parts, msb);
    /* what Missions leads to is there once, or the build says so */
    const placeOf = (type: number, what: string, id: number): Vec3 => {
        const [part, ...more] = parts.filter(p => p.type === type && p.id === id);
        if (!part || more.length > 0) throw new Error(`${blockFile(block.area)}: ${what} ${id} is placed ${part ? more.length + 1 : 0} times`);
        return part.position;
    };
    const stones = block.area === NEXUS ? NEXUS_STONES.map(s => nexusStonePin(s, placeOf(PART_OBJECT, 'archstone', s.object))) : [];
    const people = PERSON_PLACES.filter(p => p.area === block.area).map(place => personPin(place, placeOf(PART_CHARACTER, 'character', place.entity)));
    const spots = STEP_SPOTS.filter(s => s.area === block.area).map(s => stepSpotPin(s, placeOf(PART_CHARACTER, 'character', s.entity)));
    const walked = drawnFloor(block, readFloor(msb, wholeOf(files.nvm)));
    const placed = [...treasures, ...archstones, ...stones, ...pins, ...people, ...spots];
    return { msb, parts, floor: [...walked, ...groundAt(block, walked, placed, { msb, parts, hkx: files.hkx })], pins: [...placed, ...seenFromHall(stones)], ladders, hkx: files.hkx };
}

/* where the walls that aren't there stand (DES-37) */
const falseWalls = ({ area }: DesBlock, parts: readonly MsbPart[]): Vec3[] =>
    parts.filter(p => p.type === PART_OBJECT && (FALSE_WALLS.get(area) ?? []).includes(p.id)).map(p => p.position);

function collisionBy({ msb, hkx }: Pick<Laid, 'msb' | 'hkx'>, shut: readonly Vec3[], sides: readonly Side[] = []): Collision | undefined {
    if (!hkx) return undefined;
    try {
        return readCollision(msb, wholeOf(hkx), sides, shut);
    } catch {
        /* recovers: the walkable floor still makes a map, its edges plain lines, as where the file is missing. A build has no way
         * to say so; `listMaps` does, for a file that isn't a collision archive at all */
        return undefined;
    }
}

function buildBlock(block: DesBlock, inputs: readonly InputFile[]): AssetOutput[] {
    const { msb, parts, floor, pins, ladders, hkx } = laidOut(block, inputs);
    const collisionOf = (sides: readonly Side[]) => collisionBy({ msb, hkx }, falseWalls(block, parts), sides);
    const map = blockMap(block.id, block.name, floor, pins, ladders, collisionOf);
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

/* the level's pieces and its world's textures, as the manifest's patterns hand them: `m02_00_00_00/m2000b0.flver`, `m02/m02_0000.tpf` */
const under = (folder: string, ending: string, inputs: readonly InputFile[]): InputFile[] =>
    inputs.filter(f => f.name.toLowerCase().startsWith(`${folder}/`) && f.name.toLowerCase().endsWith(ending));
const piecesOf = (block: DesBlock, inputs: readonly InputFile[]) => under(blockFile(block.area), '.flver', inputs);
const texturesOf = (block: DesBlock, inputs: readonly InputFile[]) => under(blockFile(block.area).slice(0, 3), '.tpf', inputs);

function buildPainted(block: DesBlock, inputs: readonly InputFile[]): AssetOutput[] {
    const { msb, parts, floor, pins, ladders, hkx } = laidOut(block, inputs);
    const shut = falseWalls(block, parts);
    const walls = shut.length > 0 ? (collisionBy({ msb, hkx }, shut)?.closed ?? []) : [];
    /* a picture with the way behind one open would tell of it; the outline is still there */
    if (walls.length < shut.length) throw new Error(`${block.name}: a wall of it can't be placed without its collision file, so no picture`);
    const named = new Map(piecesOf(block, inputs).map(f => [f.name.toLowerCase().replace(/^.*\/|\.flver$/g, ''), f]));
    return levelPictures(block.id, groundOf(floor, pins, ladders), parts, { pieces: named, textures: texturesOf(block, inputs), walls });
}

/** An asset of pictures: what it is called on the cog, which names nobody, and the files it is made from. */
interface PictureAsset {
    readonly id: string;
    readonly label: string;
    readonly files: readonly string[];
    readonly build: (read: (name: string) => Uint8Array) => AssetOutput[];
}

const screensOf = (pictures: readonly ScreenPicture[]): string[] => [...new Set(pictures.map(p => screenFile(p.screen)))];

const isPerson = (id: string): id is PersonId => id in DES_PEOPLE_NAMES;
const FACES = Object.entries(FACE_PICTURES).flatMap(([id, picture]) => (isPerson(id) ? [{ slug: actorLabelToSlug(DES_PEOPLE_NAMES[id]), picture }] : []));

export const PICTURE_ASSETS: readonly PictureAsset[] = [
    ...DES_BOSSES.map((boss, i): PictureAsset => {
        const picture = DEMON_PICTURES[boss];
        return {
            id: `pictures.demon-${i + 1}`,
            label: `Ref pictures: demons, ${i + 1} of ${DES_BOSSES.length}`,
            files: demonModels(picture).map(modelFile),
            build: read => {
                const still = demonStill(picture, model => read(modelFile(model)));
                /* for its Ref page, and again for the list of enemies, whose pictures the app keeps apart */
                return [imageOutput(demonPictureId(boss), 'icon', still), imageOutput(enemyPictureId(boss), 'actor', still)];
            },
        };
    }),
    {
        id: 'pictures.characters',
        label: 'Ref pictures: characters',
        files: screensOf(Object.values(PERSON_PICTURES)),
        build: read =>
            Object.entries(PERSON_PICTURES).map(([id, p]) =>
                imageOutput(personPictureId(id), 'icon', screenPicture(p, read(screenFile(p.screen)), STILL_WIDTH, STILL_HEIGHT)),
            ),
    },
    {
        id: 'pictures.faces',
        label: 'Map: faces for the people met',
        files: screensOf(FACES.map(f => f.picture)),
        build: read => FACES.map(({ slug, picture }) => imageOutput(slug, 'actor', screenPicture(picture, read(screenFile(picture.screen)), FACE_SIDE, FACE_SIDE))),
    },
    {
        id: 'pictures.screen',
        label: 'Ref picture: the game’s screen',
        files: [SCREEN_FILE],
        build: read => [imageOutput(DES_SCREEN_PICTURE_ID, 'icon', screenDrawn(read(SCREEN_FILE)))],
    },
];

/** The files the list of enemies is made from, as the manifest's patterns hand them. */
export const ENEMY_FILES = ['gameparam/npcparam.param', 'gameparam/speffectparam.param'] as const;

function buildEnemies(inputs: readonly InputFile[]): AssetOutput[] {
    const [npc, effects] = ENEMY_FILES.map(name => {
        const file = find(inputs, name);
        if (!file) throw new Error(`${ENEMIES_LABEL}: no ${name} among ${inputs.length} files`);
        return wholeOf(file);
    });
    if (!npc || !effects) throw new Error(`${ENEMIES_LABEL}: a file short`);
    return [{ kind: 'notes', id: ENEMIES_ASSET, json: JSON.stringify(enemyNotes(npc, effects)) }];
}

function listEnemies(inputs: readonly InputFile[]): AssetList {
    const lacks = ENEMY_FILES.filter(name => !find(inputs, name));
    if (lacks.length === ENEMY_FILES.length) return { assets: [], notes: [] };
    if (lacks.length > 0) return { assets: [], notes: [`${ENEMIES_LABEL}: no ${lacks.join(', ')}, so no list`] };
    return { assets: [{ id: ENEMIES_ASSET, label: ENEMIES_LABEL }], notes: [] };
}

function buildPictures(asset: PictureAsset, inputs: readonly InputFile[]): AssetOutput[] {
    return asset.build(name => {
        const file = find(inputs, name);
        if (!file) throw new Error(`${asset.label}: no ${name} among ${inputs.length} files`);
        return wholeOf(file);
    });
}

/* what the maps lose where the collision can't be had: a map is built all the same */
function collisionNotes(found: ReadonlyArray<{ readonly name: string; readonly hkx: InputFile | undefined }>): string[] {
    if (found.every(b => !b.hkx)) return ["no collision files (.hkxfilebnd) here, so the maps don't tell walls from drops"];
    return found.flatMap(({ name, hkx }) => {
        if (hkx && isCollision(hkx)) return [];
        return [`${name}: its collision file (.hkxfilebnd) ${hkx ? "can't be read" : 'is missing'}, so its map doesn't tell walls from drops`];
    });
}

/* of one folder's assets, those whose files are all there; a folder that has some says what the rest lack */
function listMaps(inputs: readonly InputFile[]): AssetList {
    const found = DES_BLOCKS.filter(b => filesOf(b, inputs));
    if (found.length === 0) return { assets: [], notes: [] };
    return {
        assets: found.map(b => ({ id: `${MAP}${b.id}`, label: `Map: ${b.name}`, locations: [b.id] })),
        notes: [
            ...DES_BLOCKS.filter(b => !found.includes(b)).map(b => `${b.name}: its files are missing, so no map`),
            ...collisionNotes(found.map(b => ({ name: b.name, hkx: filesOf(b, inputs)?.hkx }))),
        ],
    };
}

/* one asset a block, after every outline: an outline is what a player waits for */
const placedIn = (msb: InputFile): string[] => {
    try {
        return readMsb(msb.read(0, msb.size)).flatMap(p => (p.type === PART_PIECE ? [p.model] : []));
    } catch {
        /* recovers: a file that can't be read is the map's own failure to tell, when it is built */
        return [];
    }
};
/* what a part's picture lacks: it is made without, and those pieces or what they wear are plain tint on it */
function lackingOf(b: DesBlock, inputs: readonly InputFile[]): string[] {
    const files = filesOf(b, inputs);
    if (!files) return [];
    const [models, archives] = [piecesOf(b, inputs), texturesOf(b, inputs)].map(fs => new Set(fs.map(f => f.name.toLowerCase().replace(/^.*\//, ''))));
    const placed = new Set(placedIn(files.msb).map(model => `${model}.flver`.toLowerCase()));
    return [...[...placed].filter(m => !models?.has(m)), ...archivesOf(worldOf(b.area)).filter(a => !archives?.has(a))];
}

function listPainted(inputs: readonly InputFile[]): AssetList {
    const found = DES_BLOCKS.filter(b => filesOf(b, inputs));
    const drawn = (b: DesBlock): boolean => piecesOf(b, inputs).length > 0 && texturesOf(b, inputs).length > 0;
    /* a part whose walls can't all be placed has no picture (`buildPainted`) */
    const walled = (b: DesBlock): boolean => {
        const hkx = filesOf(b, inputs)?.hkx;
        return !FALSE_WALLS.has(b.area) || (hkx !== undefined && isCollision(hkx));
    };
    const has = (b: DesBlock): boolean => drawn(b) && walled(b);
    const lacking = found.filter(has).flatMap(b => {
        const [first, ...more] = lackingOf(b, inputs);
        return first === undefined ? [] : [`${b.name}: ${first}${more.length > 0 ? ` and ${more.length} more of its models and textures are` : ' is'} missing, so parts of its painted map are blank`];
    });
    return {
        assets: found.filter(has).map(b => ({ id: `${PAINTED}${b.id}`, label: `Map picture: ${b.name}`, locations: [b.id] })),
        notes: found.some(has)
            ? lacking.concat(found.filter(b => !has(b)).map(b => `${b.name}: its ${drawn(b) ? 'collision file (.hkxfilebnd) is' : 'models (.flver) or textures (.tpf) are'} missing, so its map is only an outline`))
            : found.length > 0
              ? ["no level models (.flver) and textures (.tpf) here, so the maps are only outlines"]
              : [],
    };
}

function listPictures(inputs: readonly InputFile[]): AssetList {
    const has = (name: string): boolean => find(inputs, name) !== undefined;
    const some = PICTURE_ASSETS.filter(a => a.files.some(has));
    const found = some.filter(a => a.files.every(has));
    /* a folder of demons' models says which demons it lacks, not that it lacks the loading screens */
    const wanted = new Set(some.flatMap(a => a.files.map(folderKind)));
    return {
        assets: found.map(({ id, label }) => ({ id, label })),
        notes: PICTURE_ASSETS.filter(a => !found.includes(a) && a.files.some(f => wanted.has(folderKind(f)))).map(
            a => `${a.label}: no ${a.files.filter(f => !has(f)).join(', ')}, so no picture`,
        ),
    };
}

/* the disc's folder a file is from, by its ending: every model is `chr`'s, every loading screen `menu`'s */
const folderKind = (file: string): string => file.slice(file.lastIndexOf('.'));

export function desExtractor(): AssetExtractor {
    return {
        listAssets(inputs: readonly InputFile[]): AssetList {
            /* the pictures last: a map is what a player waits for */
            const lists = [listMaps(inputs), listPainted(inputs), listEnemies(inputs), listPictures(inputs)];
            const [assets, notes] = [lists.flatMap(l => l.assets), lists.flatMap(l => l.notes)];
            if (assets.length === 0 && notes.length === 0)
                return {
                    assets,
                    notes: ["none of Demon's Souls' files here: the maps need the unpacked disc's PS3_GAME/USRDIR/map folder, the pictures its chr and menu folders, the enemies its param folder"],
                };
            return { assets, notes };
        },
        buildAsset(id: string, inputs: readonly InputFile[]): AssetOutput[] {
            if (id === ENEMIES_ASSET) return buildEnemies(inputs);
            const picture = PICTURE_ASSETS.find(a => a.id === id);
            if (picture) return buildPictures(picture, inputs);
            const painted = DES_BLOCKS.find(b => `${PAINTED}${b.id}` === id);
            if (painted) return buildPainted(painted, inputs);
            const block = DES_BLOCKS.find(b => `${MAP}${b.id}` === id);
            if (!block) throw new Error(`no asset ${id}`);
            return buildBlock(block, inputs);
        },
    };
}
