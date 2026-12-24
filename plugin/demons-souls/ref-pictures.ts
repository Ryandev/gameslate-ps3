import type { PersonId } from './people.js';
import type { DesBoss } from './manual-text.js';
import type { Turn } from './tools/pose.js';
import type { StillView } from './tools/still.js';

/*
 * The pictures beside Ref's people and demons, made on the player's PC from their own disc: a demon's is a still of its
 * model, a person's is cut from the loading screen that introduces them by name. Which file is whose is an
 * id: the demons' are the character each world's map files place under the demon's own number, named in the
 * game's character table (`npcparam.param`); the loading screens are captioned.
 */

/** A demon's still. */
export interface DemonPicture {
    /** its model's folder and archive in the disc's `chr` */
    readonly model: string;
    readonly view: StillView;
    /** how it stands, where it is modelled with its arms out */
    readonly pose?: readonly Turn[];
    /** the smaller ones about it, and where: metres to its left and in front of it, and the degrees each turns */
    readonly crowd?: { readonly model: string; readonly stand: ReadonlyArray<{ readonly x: number; readonly z: number; readonly turn: number }> };
}

/* set about it by us for the picture, not where the game stands them */
const PHALANX_CROWD = [
    { x: -4.4, z: -2.6, turn: 20 },
    { x: -1.6, z: -4.8, turn: -60 },
    { x: 1.9, z: -4.6, turn: -50 },
    { x: 4.4, z: -2.6, turn: -70 },
];

export const DEMON_PICTURES: Readonly<Record<DesBoss, DemonPicture>> = {
    phalanx: { model: 'c5001', view: { turn: 0, above: 14, light: 4.5 }, crowd: { model: 'c5000', stand: PHALANX_CROWD } },
    'tower-knight': {
        model: 'c5010',
        view: { turn: 25, above: 0, light: 1.6, cut: { bottom: 0.62 } },
        pose: [
            { bone: 'r_upperarm', roll: 55 },
            { bone: 'r_forearm', pitch: -50 },
            { bone: 'l_upperarm', roll: -65 },
            { bone: 'l_forearm', roll: 60, yaw: 70 },
            { bone: 'l_hand', roll: 90 },
        ],
    },
    penetrator: {
        model: 'c5020',
        view: { turn: 25, above: 0, light: 1.6, cut: { bottom: 0.62 } },
        pose: [
            { bone: 'r_upperarm', roll: 60 },
            { bone: 'r_forearm', pitch: -40 },
            { bone: 'l_upperarm', roll: -65 },
        ],
    },
    'armor-spider': { model: 'c5100', view: { turn: 25, above: 12, light: 2.2, cut: { left: 0.05, right: 0.95, bottom: 0.7 } } },
    flamelurker: {
        model: 'c4050',
        view: { turn: 20, above: 0, light: 2.3, cut: { bottom: 0.62 } },
        pose: [
            { bone: 'r upperarm', roll: 45 },
            { bone: 'r forearm', yaw: -60 },
            { bone: 'l upperarm', roll: -45 },
            { bone: 'l forearm', yaw: 60 },
            { bone: 'head', pitch: 25 },
        ],
    },
    'dragon-god': { model: 'c6050', view: { turn: 35, above: 0, light: 1.5, cut: { right: 0.6, top: 0.55 } } },
    'fools-idol': {
        model: 'c5060',
        view: { turn: 15, above: 0, light: 1.6, cut: { bottom: 0.55 } },
        /* four arms: the upper two raised */
        pose: [
            { bone: 'c5060 r upperarm', roll: -20 },
            { bone: 'c5060 r forearm', roll: -45 },
            { bone: 'c5060 l upperarm', roll: 20 },
            { bone: 'c5060 l forearm', roll: 45 },
        ],
    },
    maneater: {
        model: 'c3040',
        view: { turn: 25, above: 0, light: 2.1 },
        pose: [
            { bone: 'r upperarm', roll: 40 },
            { bone: 'l upperarm', roll: -40 },
        ],
    },
    'old-monk': {
        model: 'c6030',
        view: { turn: 10, above: 0, light: 1, cut: { left: 0.35, right: 0.67, bottom: 0.44 } },
        pose: [
            { bone: 'bip01 r upperarm', roll: 50 },
            { bone: 'bip01 l upperarm', roll: -50 },
        ],
    },
    adjudicator: {
        model: 'c5040',
        view: { turn: 15, above: 5, light: 1.2 },
        pose: [
            { bone: 'r upperarm', roll: 30 },
            { bone: 'l upperarm', roll: -30 },
        ],
    },
    'old-hero': {
        model: 'c6020',
        view: { turn: 20, above: 0, light: 1.9, cut: { bottom: 0.62 } },
        pose: [
            { bone: 'r upperarm', roll: 55 },
            { bone: 'l upperarm', roll: -60 },
        ],
    },
    'storm-king': { model: 'c5030', view: { turn: 20, above: 40, light: 1.8, cut: { top: 0.68 } } },
    leechmonger: {
        model: 'c5090',
        view: { turn: 15, above: 0, light: 4.5 },
        pose: [
            { bone: 'c5090_r_upperarm', roll: 35 },
            { bone: 'c5090_l_upperarm', roll: -35 },
        ],
    },
    'dirty-colossus': {
        model: 'c5080',
        view: { turn: -15, above: 0, light: 2.1 },
        pose: [
            { bone: 'c5080_r upperarm', roll: 40 },
            { bone: 'c5080_l upperarm', roll: -40 },
        ],
    },
    'maiden-astraea': { model: 'c6040', view: { turn: 15, above: 0, light: 1, cut: { bottom: 0.6 } } },
};

/** The picture a demon's Ref entry draws. */
export const demonPictureId = (boss: DesBoss): string => `ref-demon-${boss}`;

/** The same picture, for the list of enemies. */
export const enemyPictureId = (boss: DesBoss): string => `enemy-${boss}`;

/** The models a demon's picture is drawn from. */
export const demonModels = ({ model, crowd }: DemonPicture): readonly string[] => (crowd ? [model, crowd.model] : [model]);

/** Where a person is on the loading screen that introduces them, as the game shows it, 1280 by 720. */
export interface ScreenPicture {
    /** the screen's archive in the disc's `menu` */
    readonly screen: string;
    /** its left, its top and its width; its height follows from what it is for */
    readonly at: readonly [left: number, top: number, width: number];
}

/** The people of Ref whom a loading screen shows, by their entry. The two smiths share one: Boldwin is
 * the white-bearded, as the model the Nexus places is, and Ed the scaled one of the tunnel. */
export const PERSON_PICTURES: Readonly<Record<string, ScreenPicture>> = {
    'maiden-in-black': { screen: '16', at: [640, 2, 520] },
    monumental: { screen: '15', at: [560, 20, 520] },
    boldwin: { screen: '06', at: [230, 92, 460] },
    ed: { screen: '06', at: [715, 3, 460] },
    freke: { screen: '03', at: [545, 96, 440] },
    urbain: { screen: '05', at: [520, 10, 520] },
};

/** The picture a person's Ref entry draws. */
export const personPictureId = (id: string): string => `ref-person-${id}`;

/** The faces the Map's dots wear, by who they are (people.ts): those whose loading screen shows one. */
export const FACE_PICTURES: Readonly<Partial<Record<PersonId, ScreenPicture>>> = {
    maiden: { screen: '16', at: [775, 8, 240] },
    monumental: { screen: '15', at: [735, 45, 250] },
    boldwin: { screen: '06', at: [420, 110, 190] },
    ed: { screen: '06', at: [815, 4, 200] },
    freke: { screen: '03', at: [640, 110, 230] },
    urbain: { screen: '05', at: [655, 25, 220] },
    biorr: { screen: '01', at: [790, 60, 190] },
    miralda: { screen: '08', at: [845, 4, 170] },
    satsuki: { screen: '09', at: [820, 25, 220] },
    rydell: { screen: '10', at: [748, 15, 190] },
    yurt: { screen: '13', at: [810, 110, 240] },
    mephistopheles: { screen: '14', at: [775, 4, 180] },
};
