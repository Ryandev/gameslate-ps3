import type { EnemyActor, GameState } from '@mabelguide/sdk';
import type { GameMemory } from '@mabelguide/sdk/plugin';
import {
    CHARACTER,
    CHARACTERS_MOST,
    CHARACTER_BYTES,
    CHARACTER_COUNT,
    CHARACTER_LIST,
    CHARACTER_ROOT,
    GUEST_MIN,
    IN_PLAY,
    MOVEMENT_TRANSFORM,
    TEAM_ENEMY,
    THING_HP,
    TRANSFORM,
    TRANSFORM_BYTES,
} from './addresses.js';
import { isBoss, isCopiedBoss } from './bosses.js';
import { bossNamed, findKind, MEETABLE, metFlag } from './enemies.js';
import { personHere, type DesPersonHere } from './people.js';
import { partOf, worldOf } from './places.js';

/*
 * The people and enemies in play, read live from the game's own list of the world's characters. Someone dead, not
 * there or on ground not loaded isn't in play, so nothing here is worked out from flags or placements.
 */

/** Where a character stands (y is up) and its turn about the vertical, in radians. */
export interface DesStand {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yaw: number;
}

export interface DesCharacter {
    /** its place in the world's list, the same for as long as the world is loaded */
    readonly index: number;
    /** the part of the world that places it, from 0, as the area word counts them */
    readonly part: number;
    /** its row in the game's character table, which says what kind it is; 0 for one made as a player is */
    readonly param: number;
    readonly entity: number;
    readonly team: number;
    readonly hp: number;
    readonly hpMax: number;
    readonly stand: DesStand;
}

export type CharactersRead =
    | { readonly kind: 'read'; readonly characters: DesCharacter[] }
    /* the manager's pointer is 0: a world is loading */
    | { readonly kind: 'gone' }
    /* a word that leads nowhere (null: its page isn't mapped) */
    | { readonly kind: 'torn'; readonly at: number; readonly word: number | null };

/** One try at the world's characters in play. */
export function followCharacters(memory: GameMemory): CharactersRead {
    const root = memory.read(BigInt(CHARACTER_ROOT), 4)?.readUInt32BE(0) ?? null;
    if (root === 0) return { kind: 'gone' };
    if (root === null || root < GUEST_MIN) return { kind: 'torn', at: CHARACTER_ROOT, word: root };
    const head = memory.read(BigInt(root), CHARACTER_COUNT + 4);
    if (head === null) return { kind: 'torn', at: root, word: null };
    const count = head.readUInt32BE(CHARACTER_COUNT);
    const list = head.readUInt32BE(CHARACTER_LIST);
    if (count === 0) return { kind: 'read', characters: [] };
    if (count > CHARACTERS_MOST) return { kind: 'torn', at: root + CHARACTER_COUNT, word: count };
    if (list < GUEST_MIN) return { kind: 'torn', at: root + CHARACTER_LIST, word: list };
    const pointers = memory.read(BigInt(list), count * 4);
    if (pointers === null) return { kind: 'torn', at: list, word: null };
    const characters: DesCharacter[] = [];
    for (let index = 0; index < count; index++) {
        const read = followCharacter(memory, pointers.readUInt32BE(index * 4), index, list + index * 4);
        if (read === null) continue;
        if ('kind' in read) return read;
        characters.push(read);
    }
    return { kind: 'read', characters };
}

/* the character at `at`, null for one that isn't in play; `from` is where the pointer to it lies */
function followCharacter(memory: GameMemory, at: number, index: number, from: number): DesCharacter | null | Extract<CharactersRead, { kind: 'torn' }> {
    if (at < GUEST_MIN) return { kind: 'torn', at: from, word: at };
    /* the word alone first: most of a world isn't in play */
    const state = memory.read(BigInt(at + CHARACTER.inPlay), 4);
    if (state === null) return { kind: 'torn', at: at + CHARACTER.inPlay, word: null };
    if (state.readUInt32BE(0) !== IN_PLAY) return null;
    const b = memory.read(BigInt(at), CHARACTER_BYTES);
    if (b === null) return { kind: 'torn', at, word: null };
    const movement = b.readUInt32BE(CHARACTER.movement);
    if (movement < GUEST_MIN) return { kind: 'torn', at: at + CHARACTER.movement, word: movement };
    const transform = memory.read(BigInt(movement + MOVEMENT_TRANSFORM), 4)?.readUInt32BE(0) ?? null;
    if (transform === null || transform < GUEST_MIN) return { kind: 'torn', at: movement + MOVEMENT_TRANSFORM, word: transform };
    const t = memory.read(BigInt(transform), TRANSFORM_BYTES);
    if (t === null) return { kind: 'torn', at: transform, word: null };
    const stand = {
        x: t.readFloatBE(TRANSFORM.x),
        y: t.readFloatBE(TRANSFORM.y),
        z: t.readFloatBE(TRANSFORM.z),
        yaw: t.readFloatBE(TRANSFORM.yaw),
    };
    /* one the game has put nowhere (its physics gave up on it) has no place to show; the rest of the world does */
    if (![stand.x, stand.y, stand.z].every(Number.isFinite)) return null;
    return {
        index,
        part: b.readUInt32BE(CHARACTER.part),
        param: b.readUInt32BE(CHARACTER.param),
        entity: b.readInt32BE(CHARACTER.entity),
        team: b.readUInt32BE(CHARACTER.team),
        hp: b.readInt32BE(CHARACTER.hp),
        hpMax: b.readInt32BE(CHARACTER.hpMax),
        stand,
    };
}

/** How near an enemy has to be to show, in metres: those the player may meet next, not a whole part's
 * (run desb02's), which would bury its treasures. */
export const ENEMY_RANGE = 40;
/** How near the player comes to someone to have met them (a wall between isn't known of). */
export const MEET_RANGE = 8;
/** Someone a floor up or down isn't met by walking past. */
export const MEET_HEIGHT = 3;

/** What the Map shows of a fight with an enemy: its health as the game holds it, a boss's name once it may be told, and
 * a boss's mark while it is hurt. The app puts up a marked one's bar as soon as it is near, and one named may still be
 * behind its fog: at its opening scene, or after a death, which gives it its health back. */
function fightOf(place: number, c: DesCharacter, met: ReadonlySet<string>): Pick<EnemyActor, 'label' | 'health' | 'boss'> {
    const world = worldOf(place);
    if (isCopiedBoss(world, c.part, c.entity)) return { label: 'Enemy' };
    const health = { left: c.hp, full: c.hpMax };
    if (!isBoss(world, c.part, c.entity)) return { label: 'Enemy', health };
    return { label: bossNamed(place, met) ?? 'Enemy', health, ...(c.hp < c.hpMax ? { boss: true } : {}) };
}

/** Who is in play and alive among the world's people. */
function peopleAlive(world: number, characters: readonly DesCharacter[]): Array<{ who: DesPersonHere; at: DesCharacter }> {
    return characters.flatMap(at => {
        const who = at.hp > 0 ? personHere(world, at.entity) : undefined;
        return who ? [{ who, at }] : [];
    });
}

const isNear = (stand: DesStand, player: DesStand): boolean =>
    Math.hypot(stand.x - player.x, stand.z - player.z) <= MEET_RANGE && Math.abs(stand.y - player.y) <= MEET_HEIGHT;

/** The people the player stands near enough to have met, by their id. */
export function peopleNear(world: number, characters: readonly DesCharacter[], player: DesStand): string[] {
    return peopleAlive(world, characters)
        .filter(({ at }) => isNear(at.stand, player))
        .map(({ who }) => who.id);
}

/** The kinds of enemy the player has met, by their flag: a living one as near as a person has to be, or any hurt within the Map's
 * reach, which an arrow meets first. */
export function kindsMet(characters: readonly DesCharacter[], player: DesStand): string[] {
    return characters.flatMap(c => {
        const kind = findKind(c.param);
        if (!kind || !MEETABLE.includes(kind)) return [];
        const { x, y, z } = c.stand;
        const struck = c.hp < c.hpMax && Math.hypot(x - player.x, y - player.y, z - player.z) <= ENEMY_RANGE;
        return struck || (c.hp > 0 && isNear(c.stand, player)) ? [metFlag(kind)] : [];
    });
}

/** What the state says of them: the people met, and the enemies near. No name of anyone not met is in it. Only
 * those of the part `place` (an area word) names: each part has a map of its own, and the rest aren't on it.
 * An enemy is "Enemy"; only a boss whose fight has begun has the name its health bar shows. */
export function actorsOf(
    place: number,
    listed: readonly DesCharacter[],
    player: DesStand,
    met: ReadonlySet<string>,
    turnOf: (yaw: number) => number,
): Required<Pick<GameState, 'npcs' | 'enemies'>> {
    const world = worldOf(place);
    const characters = listed.filter(c => c.part === partOf(place));
    const at = ({ x, y, z, yaw }: DesStand) => ({ x, y, z, ...(Number.isFinite(yaw) ? { headingDeg: turnOf(yaw) } : {}) });
    return {
        npcs: peopleAlive(world, characters)
            .filter(({ who }) => met.has(who.id))
            .map(({ who, at: c }) => ({ id: `person-${c.entity}`, label: who.name, ...at(c.stand) })),
        enemies: characters
            .filter(
                c =>
                    c.hp > 0 &&
                    c.team === TEAM_ENEMY &&
                    c.hpMax > THING_HP &&
                    !personHere(world, c.entity) &&
                    Math.hypot(c.stand.x - player.x, c.stand.y - player.y, c.stand.z - player.z) <= ENEMY_RANGE,
            )
            .map(c => ({ id: `enemy-${c.index}`, ...fightOf(place, c, met), ...at(c.stand) })),
    };
}
