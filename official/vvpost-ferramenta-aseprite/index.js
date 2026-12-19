"use strict";
// Adaptado de with-pebbly/aseprite-ai-artist, src/lib/grid.ts (7f8e757), MIT.
class LiveError extends Error {
    constructor(code, message) { super(message); this.code = code; }
}
const TRANSPARENT_GLYPH = ".";
function compileGrid(op, canvas) {
    const legend = new Map();
    if (!Object.hasOwn(op.legend, TRANSPARENT_GLYPH))
        legend.set(TRANSPARENT_GLYPH, null);
    for (const [glyph, color] of Object.entries(op.legend)) {
        // Code points, not UTF-16 units: a glyph outside the BMP is still one cell.
        if (Array.from(glyph).length !== 1) {
            throw new LiveError("invalid_args", `Legend key '${glyph}' is not a single character. Every grid cell is exactly one glyph, so every legend key must be one too.`, { glyph });
        }
        legend.set(glyph, color);
    }
    const grid = op.rows.map((row) => Array.from(row));
    const height = grid.length;
    const width = grid[0]?.length ?? 0;
    if (height === 0 || width === 0) {
        throw new LiveError("invalid_args", "A grid needs at least one row with at least one cell.");
    }
    if (width > canvas.width || height > canvas.height) {
        throw new LiveError("too_large", `Grid is ${width}×${height} but the canvas is ${canvas.width}×${canvas.height}. A grid can cover the whole canvas, not more — ` +
            `check for extra rows or columns.`, { width, height, canvasWidth: canvas.width, canvasHeight: canvas.height });
    }
    // Ragged rows are the commonest way a model miscounts a grid. Padding or
    // truncating would silently shift everything right of the mistake, so name
    // the row instead and let the model fix the one line that is wrong.
    for (let r = 0; r < height; r++) {
        const length = grid[r].length;
        if (length !== width) {
            throw new LiveError("invalid_args", `Grid row ${r} (y=${op.y + r}) has ${length} cell(s) but row 0 has ${width}. Every row must be the same width — ` +
                `pad with '${TRANSPARENT_GLYPH}' rather than leaving a row short.`, { row: r, y: op.y + r, cells: length, expected: width });
        }
        for (let c = 0; c < width; c++) {
            const glyph = grid[r][c];
            if (!legend.has(glyph)) {
                throw new LiveError("invalid_args", `Grid row ${r}, column ${c} (x=${op.x + c}, y=${op.y + r}) uses '${glyph}', which is not in the legend. ` +
                    `Add it to the legend or use '${TRANSPARENT_GLYPH}' for transparent.`, { row: r, column: c, x: op.x + c, y: op.y + r, glyph });
            }
        }
    }
    const cells = grid.map((row) => row.map((glyph) => legend.get(glyph) ?? null));
    return compileCells(cells, op.x, op.y, op.transparent);
}
/**
 * Compile a rectangle of colours (null = transparent) placed at x/y into wire
 * ops. Shared by `grid` and `image`, so both erase, merge and batch the same way.
 * Callers check the size against the canvas first.
 */
function compileCells(cells, x, y, transparent) {
    const height = cells.length;
    const width = cells[0]?.length ?? 0;
    const byColor = new Map();
    // Erased cells merge into rectangles: horizontal runs per row, then runs with
    // the same span in consecutive rows grow one rectangle downward. A transparent
    // margin around a sprite then costs a handful of clears, not one per cell.
    const erases = [];
    let open = new Map();
    let painted = 0;
    let erased = 0;
    for (let r = 0; r < height; r++) {
        const row = cells[r];
        const next = new Map();
        let c = 0;
        while (c < width) {
            const color = row[c] ?? null;
            if (color !== null) {
                const points = byColor.get(color) ?? [];
                points.push({ x: x + c, y: y + r });
                byColor.set(color, points);
                painted++;
                c++;
                continue;
            }
            const start = c;
            while (c < width && (row[c] ?? null) === null)
                c++;
            if (transparent === "skip")
                continue;
            erased += c - start;
            const key = `${start}:${c - start}`;
            const above = open.get(key);
            if (above) {
                above.height++;
                next.set(key, above);
            }
            else {
                const rect = { x: x + start, y: y + r, width: c - start, height: 1 };
                erases.push(rect);
                next.set(key, rect);
            }
        }
        open = next;
    }
    const ops = erases.map((region) => ({ kind: "clear", region }));
    for (const [color, points] of byColor)
        ops.push({ kind: "pixels", color, points });
    return { ops, width, height, painted, erased };
}
module.exports = { commands: { grade: { async run({ args }) {
                const rows = args.linhas.replace(/\r\n/g, '\n').split('\n');
                const legend = JSON.parse(args.legenda);
                if (!legend || Array.isArray(legend) || typeof legend !== 'object' ||
                    Object.values(legend).some(c => typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c)))
                    throw new Error('Informe cores #RRGGBB.');
                const result = compileGrid({ x: 0, y: 0, rows, legend, transparent: 'skip' }, { width: 64, height: 64 });
                return { text: JSON.stringify(result.ops), ...result };
            } } } };
