import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import webp from 'node-webpmux';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const SIZE = 512;
const PAD = 26;
const BOX = SIZE - PAD * 2;
const NARROW = 0.82;           // Arial Narrow ≈ Arial at 82 % width
const LINE_HEIGHT = 1.0;
const MIN_FONT = 14;
const MAX_FONT = 300;
const SPLIT_BELOW = 48;        // below this size, prefer breaking very long words
const LONG_WORD = 13;          // how many letters a word needs before it may be broken
const BLUR = 2.2;
const FONT = 'BratText, BratEmoji';

export const MAX_CHARS = 300;
export const MAX_SIZE = 2048;
export const MAX_ANIMATED_SIZE = 1024; // every frame is kept in memory before encoding
export const BACKGROUNDS = Object.freeze({ white: '#FFFFFF', green: '#8ACE00' });

const WORD_MS = 500;
const LETTER_MS = 220;
const FINAL_HOLD_MS = 1800;
const PAGE_HOLD_MS = 1000;
const PAGE_MIN_FONT = 80;
const MAX_FRAMES = 30;
const DEFAULT_MAX_BYTES = 480 * 1024; // WhatsApp rejects animated stickers over 500 KB
const ANIM_EFFORT = 1;                // every frame changes completely; higher effort barely helps

// Color emoji fonts that usually come with the operating system.
const SYSTEM_EMOJI_FONTS = [
    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf',
    '/usr/share/fonts/noto/NotoColorEmoji.ttf',
    '/usr/share/fonts/google-noto-emoji/NotoColorEmoji.ttf',
    '/usr/share/fonts/noto-emoji/NotoColorEmoji.ttf',
    '/System/Library/Fonts/Apple Color Emoji.ttc',
    'C:\\Windows\\Fonts\\seguiemj.ttf'
];

let textReady = false;
let emojiReady = false;

function ensureFonts() {
    if (!textReady) {
        GlobalFonts.registerFromPath(path.join(HERE, 'fonts', 'Arimo-Regular.ttf'), 'BratText');
        textReady = true;
    }
    if (!emojiReady) {
        const found = SYSTEM_EMOJI_FONTS.find(f => fs.existsSync(f));
        if (found) setEmojiFont(found);
        emojiReady = true; // without a font, emoji just fall back to whatever canvas finds
    }
}

/**
 * Use this font for emoji (for example Noto Color Emoji).
 * @param {string} file  path to a .ttf / .ttc color emoji font
 */
export function setEmojiFont(file) {
    if (!fs.existsSync(file)) throw new Error(`brat-sticker: emoji font not found: ${file}`);
    GlobalFonts.registerFromPath(file, 'BratEmoji');
    emojiReady = true;
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const graphemes = (s) => Array.from(segmenter.segment(s), g => g.segment);

/**
 * Normalizes the text: plain spaces, at most one empty line in a row, trimmed and
 * (by default) lowercase like the original style.
 */
export function cleanText(text, { lowercase = true } = {}) {
    const out = String(text ?? '')
        .replace(/\r\n?/g, '\n')
        .replace(/[\t\u00A0\u2000-\u200B\u3000]/g, ' ')
        .split('\n').map(l => l.replace(/ +/g, ' ').trim()).join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return lowercase ? out.toLowerCase() : out;
}

function resolveBackground(bg) {
    if (!bg) return BACKGROUNDS.white;
    return BACKGROUNDS[bg] || bg;
}

/**
 * Finds the biggest font size at which the text fits and places every word. Line breaks
 * typed by the user are kept. If a very long word would force tiny letters, that word
 * is broken instead of shrinking everything.
 */
function layoutText(ctx, text, maxSize = MAX_FONT) {
    const paragraphs = text.split('\n').map(p => p.split(' ').filter(Boolean));
    const width = (w) => ctx.measureText(w).width * NARROW;

    // split: 0 = never break words, 1 = only long ones, 2 = any (last resort)
    const wrap = (size, split, final = false) => {
        ctx.font = `${size}px ${FONT}`;
        const space = width(' ');
        const lines = [];
        for (const words of paragraphs) {
            const before = lines.length;
            let cur = [], curW = 0;
            const push = () => { lines.push({ words: cur }); cur = []; curW = 0; };
            for (const word of words) {
                let pieces = [word];
                if (width(word) > BOX) {
                    const canSplit = split === 2 || (split === 1 && graphemes(word).length >= LONG_WORD);
                    if (!canSplit) return null;
                    pieces = []; let chunk = '';
                    for (const g of graphemes(word)) {
                        if (chunk && width(chunk + g) > BOX) { pieces.push(chunk); chunk = ''; }
                        chunk += g;
                    }
                    if (chunk) pieces.push(chunk);
                }
                for (const piece of pieces) {
                    const pw = width(piece);
                    const add = cur.length ? space + pw : pw;
                    if (cur.length && curW + add > BOX) push();
                    cur.push(piece);
                    curW += cur.length > 1 ? space + pw : pw;
                }
            }
            if (cur.length) push();
            if (lines.length === before) lines.push({ words: [] }); // empty line
        }
        const lh = size * LINE_HEIGHT;
        if (!final && lines.length * lh > BOX) return null;
        return { size, lh, lines, space };
    };

    const largest = (split) => {
        let lo = MIN_FONT, hi = Math.max(MIN_FONT, maxSize), found = null;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const r = wrap(mid, split);
            if (r) { found = r; lo = mid + 1; } else hi = mid - 1;
        }
        return found;
    };
    let best = largest(0);
    if (!best || best.size < SPLIT_BELOW) {
        const split = largest(1);
        if (split && (!best || split.size > best.size)) best = split;
    }
    if (!best) best = wrap(MIN_FONT, 2, true);

    // Lines with two or more words are justified edge to edge; single words go left.
    // The block sticks to the top (centered, the animation jumped around).
    ctx.font = `${best.size}px ${FONT}`;
    const placed = [];
    best.lines.forEach((ln, i) => {
        const ws = ln.words.map(width);
        const total = ws.reduce((a, b) => a + b, 0);
        const gap = ln.words.length > 1 ? (BOX - total) / (ln.words.length - 1) : 0;
        let x = PAD;
        ln.words.forEach((w, j) => {
            placed.push({ w, x, y: PAD + i * best.lh });
            x += ws[j] + gap;
        });
    });
    return { size: best.size, placed };
}

function paint(ctx, lay, bg, color, scale = 1) {
    const px = ctx.canvas.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    ctx.font = `${lay.size}px ${FONT}`;
    const lift = lay.size * 0.06; // the font box has extra room on top
    for (const p of lay.placed) {
        ctx.setTransform(NARROW * scale, 0, 0, scale, p.x * scale, (p.y - lift) * scale);
        ctx.fillText(p.w, 0, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
}

const rgba = (ctx) => {
    const px = ctx.canvas.width;
    return Buffer.from(ctx.getImageData(0, 0, px, px).data.buffer);
};

function resolveSize(size, max) {
    if (size == null) return SIZE;
    const n = Number(size);
    if (!Number.isInteger(n) || n < 64 || n > max) throw new Error(`brat-sticker: size must be a whole number between 64 and ${max}`);
    return n;
}

function blurred(img, opts, scale) {
    const sigma = (opts.blur ?? BLUR) * scale;
    return sigma >= 0.3 ? img.blur(sigma) : img;
}

/**
 * Adds WhatsApp sticker metadata (pack name, author, emojis) without re-encoding.
 * @param {Buffer} buffer  a WebP image
 */
export async function addStickerMetadata(buffer, { pack = '', author = '', packId = 'brat-sticker', emojis = ['🟩'] } = {}) {
    const img = new webp.Image();
    await img.load(buffer);
    const json = {
        'sticker-pack-id': packId,
        'sticker-pack-name': pack,
        'sticker-pack-publisher': author,
        emojis
    };
    const head = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
    const body = Buffer.from(JSON.stringify(json), 'utf-8');
    const exif = Buffer.concat([head, body]);
    exif.writeUIntLE(body.length, 14, 4);
    img.exif = exif;
    return img.save(null);
}

function prepare(text, opts) {
    const clean = cleanText(text, opts);
    if (!clean) throw new Error('brat-sticker: text is empty');
    if (clean.length > (opts.maxChars ?? MAX_CHARS)) throw new Error(`brat-sticker: text is longer than ${opts.maxChars ?? MAX_CHARS} characters`);
    ensureFonts();
    return clean;
}

/**
 * Static brat image.
 * @param {string} text
 * @param {BratOptions & { format?: 'webp'|'png'|'jpeg', quality?: number, signal?: AbortSignal }} [opts]
 * @returns {Promise<Buffer>}  WebP sticker (with metadata), PNG or JPEG
 */
export async function brat(text, opts = {}) {
    opts.signal?.throwIfAborted();
    const clean = prepare(text, opts);
    const px = resolveSize(opts.size, MAX_SIZE);
    const scale = px / SIZE;
    const canvas = createCanvas(px, px);
    const ctx = canvas.getContext('2d');
    paint(ctx, layoutText(ctx, clean), resolveBackground(opts.background), opts.color || '#000000', scale);
    const img = blurred(sharp(rgba(ctx), { raw: { width: px, height: px, channels: 4 } }), opts, scale);
    opts.signal?.throwIfAborted();
    if (opts.format === 'png') return img.png().toBuffer();
    if (opts.format === 'jpeg' || opts.format === 'jpg') return img.jpeg({ quality: opts.quality ?? 90 }).toBuffer();
    const out = await img.webp({ quality: opts.quality ?? 80 }).toBuffer();
    opts.signal?.throwIfAborted();
    return opts.metadata === false ? out : addStickerMetadata(out, opts);
}

function splitPages(text, sizeOf) {
    const words = [...text.matchAll(/\S+/g)].map(m => ({ index: m.index, end: m.index + m[0].length }));
    const pages = [];
    let page = [];
    for (const w of words) {
        if (page.length && sizeOf(text.slice(page[0].index, w.end)) < PAGE_MIN_FONT) {
            pages.push(page);
            page = [];
        }
        page.push(w);
    }
    if (page.length) pages.push(page);
    return pages;
}

/**
 * What each frame of the animation shows.
 * @param {string} text  already cleaned
 * @param {(t: string) => number} [sizeOf]  font size at which a text fits; without it, one page
 * @returns {{ text: string, ms: number, page: number }[]}
 */
export function animationSteps(text, sizeOf = null) {
    const words = [...text.matchAll(/\S+/g)];
    if (words.length === 1) {
        const letters = graphemes(words[0][0]);
        if (letters.length > 1) {
            const step = Math.max(1, Math.ceil(letters.length / MAX_FRAMES));
            const frames = [];
            for (let n = step; n < letters.length; n += step) frames.push({ text: letters.slice(0, n).join(''), ms: LETTER_MS, page: 0 });
            frames.push({ text: words[0][0], ms: FINAL_HOLD_MS, page: 0 });
            return frames;
        }
    }
    const pages = sizeOf
        ? splitPages(text, sizeOf)
        : [words.map(m => ({ index: m.index, end: m.index + m[0].length }))];
    const step = Math.max(1, Math.ceil(words.length / MAX_FRAMES));
    const ms = WORD_MS * Math.min(step, 2);
    const frames = [];
    pages.forEach((page, p) => {
        const start = page[0].index;
        const last = p === pages.length - 1;
        for (let n = step; n < page.length; n += step) {
            frames.push({ text: text.slice(start, page[n - 1].end), ms, page: p });
        }
        frames.push({ text: text.slice(start, page[page.length - 1].end), ms: last ? FINAL_HOLD_MS : PAGE_HOLD_MS, page: p });
    });
    return frames;
}

/**
 * Animated brat: words appear one by one.
 * @param {string} text
 * @param {BratOptions & { format?: 'webp'|'gif', maxBytes?: number, signal?: AbortSignal }} [opts]
 * @returns {Promise<Buffer>}  animated WebP sticker (with metadata) or GIF
 */
export async function bratAnimated(text, opts = {}) {
    const clean = prepare(text, opts);
    const bg = resolveBackground(opts.background);
    const color = opts.color || '#000000';
    const gif = opts.format === 'gif';
    const px = resolveSize(opts.size, MAX_ANIMATED_SIZE);
    const scale = px / SIZE;
    const canvas = createCanvas(px, px);
    const ctx = canvas.getContext('2d');

    const steps = animationSteps(clean, (t) => layoutText(ctx, t).size);
    const raws = [];
    let prevSize = MAX_FONT, prevPage = 0; // inside a page the letters never grow
    for (const s of steps) {
        opts.signal?.throwIfAborted();
        if (s.page !== prevPage) { prevSize = MAX_FONT; prevPage = s.page; }
        const lay = layoutText(ctx, s.text, prevSize);
        prevSize = lay.size;
        paint(ctx, lay, bg, color, scale);
        raws.push(rgba(ctx));
    }
    const delay = steps.map(s => s.ms);
    const frames = Buffer.concat(raws);
    const maxBytes = opts.maxBytes ?? (gif ? Infinity : DEFAULT_MAX_BYTES);
    const tries = gif ? [256, 128, 64, 32] : [70, 50, 30];

    let out;
    for (const level of tries) {
        opts.signal?.throwIfAborted();
        const img = blurred(sharp(frames, { raw: { width: px, height: px * steps.length, channels: 4, pageHeight: px } }), opts, scale);
        out = await (gif
            ? img.gif({ loop: 0, delay, colours: level, effort: 3 })
            : img.webp({ loop: 0, delay, quality: level, effort: ANIM_EFFORT })
        ).toBuffer();
        if (out.length <= maxBytes) break;
    }
    return gif || opts.metadata === false ? out : addStickerMetadata(out, opts);
}

/**
 * Renders a brat and writes it to a file.
 * @param {string} text
 * @param {string} file  output path
 * @param {BratOptions & { animated?: boolean, format?: 'webp'|'png'|'jpeg'|'gif', maxBytes?: number, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ file: string, bytes: number }>}
 */
export async function bratFile(text, file, opts = {}) {
    if (!file) throw new Error('brat-sticker: missing output file');
    const { animated, ...rest } = opts;
    const buffer = animated ? await bratAnimated(text, rest) : await brat(text, rest);
    await fs.promises.writeFile(file, buffer);
    return { file, bytes: buffer.length };
}

/**
 * @typedef {object} BratOptions
 * @property {'white'|'green'|string} [background]  a preset or any CSS color
 * @property {string} [color]       text color (default black)
 * @property {boolean} [lowercase]  default true
 * @property {number} [size]        width and height in pixels (default 512)
 * @property {number} [blur]        default 2.2
 * @property {number} [maxChars]    default 300
 * @property {boolean} [metadata]   add sticker metadata to WebP (default true)
 * @property {string} [pack]        sticker pack name
 * @property {string} [author]      sticker pack author
 * @property {string} [packId]
 * @property {string[]} [emojis]
 */

export default brat;
