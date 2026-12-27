/*
 * Triangles as rows of pixels, inside a box: a block's ground is a thin path across a mostly empty page, so whatever a
 * picture is made in is only as large as the ground (tools/painted.ts).
 */

/** The part of a page that is worked on: pixels `x0` to `x0 + w`, `y0` to `y0 + h`. */
export interface Box {
    readonly x0: number;
    readonly y0: number;
    readonly w: number;
    readonly h: number;
}

/** `row` is where the box's row starts less the box's left edge, so `row + x` is a pixel's place in the box for the page's own x.
 * `w1` and `w2` are the shares the second and third corner have in the pixel at `from`, and `d1` and `d2` what each gains a pixel. */
export type Visit = (row: number, from: number, to: number, w1: number, w2: number, d1: number, d2: number) => void;

/** One triangle's pixels whose middles are inside, a row at a time. */
export function rows({ x0: left0, y0: top0, w, h }: Box, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, visit: Visit): void {
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0) return;
    const least = y0 < y1 ? (y0 < y2 ? y0 : y2) : y1 < y2 ? y1 : y2;
    const most = y0 > y1 ? (y0 > y2 ? y0 : y2) : y1 > y2 ? y1 : y2;
    const toY = Math.min(top0 + h - 1, Math.floor(most - 0.5));
    for (let y = Math.max(top0, Math.ceil(least - 0.5)); y <= toY; y++) {
        const at = y + 0.5;
        let left = Infinity;
        let right = -Infinity;
        if (y0 !== y1 && (y0 < y1 ? at >= y0 && at <= y1 : at >= y1 && at <= y0)) left = right = x0 + ((at - y0) / (y1 - y0)) * (x1 - x0);
        if (y1 !== y2 && (y1 < y2 ? at >= y1 && at <= y2 : at >= y2 && at <= y1)) {
            const x = x1 + ((at - y1) / (y2 - y1)) * (x2 - x1);
            if (x < left) left = x;
            if (x > right) right = x;
        }
        if (y2 !== y0 && (y2 < y0 ? at >= y2 && at <= y0 : at >= y0 && at <= y2)) {
            const x = x2 + ((at - y2) / (y0 - y2)) * (x0 - x2);
            if (x < left) left = x;
            if (x > right) right = x;
        }
        const from = Math.max(left0, Math.ceil(left - 0.5));
        const to = Math.min(left0 + w - 1, Math.floor(right - 0.5));
        if (from > to) continue;
        const dx = from + 0.5 - x0;
        visit((y - top0) * w - left0, from, to, (dx * (y2 - y0) - (x2 - x0) * (at - y0)) / area, ((x1 - x0) * (at - y0) - dx * (y1 - y0)) / area, (y2 - y0) / area, (y0 - y1) / area);
    }
}
