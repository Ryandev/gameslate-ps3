/*
 * Runs what a part's script does as the part loads, as far as its doors and fog go: its two Initialize functions,
 * statement by statement, on a set of event flags. Of a condition it knows the event flags, whether the player is a guest
 * (never), and whether a tendency's event is on (as told); a branch on anything else, and every loop, is left out.
 * A reader of the scripts' shape for scripts.test.ts, nothing of theirs copied.
 */

/** What the scripts leave an object as: the number of the animation it is stood at the end of, or gone. */
export interface Loaded {
    readonly flags: ReadonlySet<number>;
    readonly pose: ReadonlyMap<number, number>;
    readonly gone: ReadonlySet<number>;
}

const bare = (lua: string): string =>
    lua
        .replace(/--\[\[[\s\S]*?\]\]/g, ' ')
        .replace(/--.*/g, ' ')
        .replace(/"[^"\n]*"/g, "''");

/** The body of a function, to the next one. */
function bodyOf(lua: string, name: RegExp): string {
    const from = lua.search(name);
    if (from < 0) return '';
    const rest = lua.slice(from).replace(/^function[^)]*\)/, '');
    const next = rest.search(/^function /m);
    return next < 0 ? rest : rest.slice(0, next);
}

type Truth = boolean | undefined;
const both = (a: Truth, b: Truth): Truth => (a === false || b === false ? false : a === undefined || b === undefined ? undefined : true);
const either = (a: Truth, b: Truth): Truth => (a === true || b === true ? true : a === undefined || b === undefined ? undefined : false);

const TERM = /^\(*\s*proxy:(\w+)\(\s*(\d*)\s*\)\s*==\s*(true|false)\s*\)*$/;

function holds(condition: string, flags: ReadonlySet<number>, tendency: boolean): Truth {
    const term = (text: string): Truth => {
        const m = TERM.exec(text.trim());
        if (!m) return undefined;
        const wanted = m[3] === 'true';
        if (m[1] === 'IsCompleteEvent') return flags.has(Number(m[2])) === wanted;
        if (m[1] === 'IsClient') return !wanted;
        if (m[1] === 'IsSuccessQWC') return tendency === wanted;
        return undefined;
    };
    return condition
        .split(/\bor\b/)
        .map(side => side.split(/\band\b/).map(term).reduce(both))
        .reduce(either);
}

/** One level of blocks: whether its statements run, whether one of its branches has, and what it is. */
interface Block {
    readonly kind: 'if' | 'loop';
    readonly outer: boolean;
    runs: boolean;
    done: boolean;
}

export function loadPart(script: string, set: Iterable<number>, tendency: boolean): Loaded {
    const lua = bare(script);
    const flags = new Set(set);
    const pose = new Map<number, number>();
    const gone = new Set<number>();
    const step = /\b(?:(els)?(?:e)?if\b([\s\S]*?)\bthen|(else)|(end)|(for|while)\b[\s\S]*?\bdo|(\w+)\s*\(([^()]*)\))/g;
    const call = (name: string, args: string[]): void => {
        const [a, b] = args.map(s => (/^\d+$/.test(s) ? Number(s) : s));
        if (name === 'SingleReset' && typeof b === 'number') flags.delete(b);
        if (typeof a !== 'number') return;
        if (name === 'SetEventFlag') {
            if (b === 1 || b === 'true') flags.add(a);
            else flags.delete(a);
        }
        if (name === 'EndAnimation' && typeof b === 'number') pose.set(a, b);
        if (name === 'SetDrawEnable') {
            if (b === 'false') gone.add(a);
            else gone.delete(a);
        }
    };
    for (const name of [/^function Initialize_m/m, /^function Second_Initialize_m/m]) {
        const blocks: Block[] = [];
        const running = (): boolean => blocks.at(-1)?.runs ?? true;
        for (const m of bodyOf(lua, name).matchAll(step)) {
            const [, elseif, condition, isElse, isEnd, loop, called, args] = m;
            const top = blocks.at(-1);
            if (condition !== undefined) {
                const truth = holds(condition, flags, tendency);
                if (elseif) {
                    if (!top) throw new Error('an elseif of no if');
                    top.runs = top.outer && !top.done && truth === true;
                    top.done ||= truth !== false;
                } else {
                    const outer = running();
                    /* of a condition not known neither branch runs */
                    blocks.push({ kind: 'if', outer, runs: outer && truth === true, done: truth !== false });
                }
            } else if (isElse) {
                if (!top) throw new Error('an else of no if');
                top.runs = top.outer && !top.done;
            } else if (loop) blocks.push({ kind: 'loop', outer: running(), runs: false, done: true });
            else if (isEnd) blocks.pop();
            else if (called !== undefined && args !== undefined && running()) call(called, args.split(',').map(s => s.trim()));
        }
    }
    return { flags, pose, gone };
}
