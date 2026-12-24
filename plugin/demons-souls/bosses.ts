import { partOf, worldOf } from './places.js';

/*
 * Which of a part's characters are its bosses: those the disc's own script of the part gives the long health bar at the
 * foot of the screen (`SetBossGauge`), by the number the part's map file places them under. Numbers only, checked by
 * `scripts.test.ts` with DES_SCRIPTS set. A number is its world's own, so each stands under its part.
 */

/** An area word → the entity ids of the bosses its part places. */
export const PART_BOSSES: ReadonlyMap<number, readonly number[]> = new Map([
    [0x01000000, [821]],
    [0x02000000, [800]],
    [0x02010000, [801]],
    [0x02020000, [802]],
    [0x02030000, [821]],
    [0x03010000, [804]],
    [0x03020000, [805]],
    [0x03030000, [822]],
    [0x04000000, [806]],
    [0x04010000, [807, 817]],
    [0x04020000, [828]],
    [0x05000000, [808]],
    [0x05010000, [809]],
    [0x05020000, [824]],
    [0x06000000, [810]],
    [0x06010000, [811]],
    [0x06020000, [825]],
    [0x08010000, [300]],
]);

/** The Fool's Idol's part. Copies of it stand about in its fight and finding the real one is the fight, so there none is told from the others. */
const COPIED_BOSS_PART = 0x04000000;
/** The real one and its five copies, by the number the part's map file places them under (checked with DES_MAP set). */
export const BOSS_AND_COPIES: readonly number[] = [806, 812, 813, 814, 815, 816];

/** Whether the character is the Fool's Idol or a copy: a bar under the one the player has hurt would say which is real. */
export const isCopiedBoss = (world: number, part: number, entity: number): boolean =>
    worldOf(COPIED_BOSS_PART) === world && partOf(COPIED_BOSS_PART) === part && BOSS_AND_COPIES.includes(entity);

/** Whether the character `entity` of a world's part is a boss the player may be told is one. */
export const isBoss = (world: number, part: number, entity: number): boolean =>
    [...PART_BOSSES].some(([area, ids]) => area !== COPIED_BOSS_PART && worldOf(area) === world && partOf(area) === part && ids.includes(entity));
