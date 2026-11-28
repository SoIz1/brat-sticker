#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { bratFile, setEmojiFont } from '../index.js';

const args = process.argv.slice(2);
const flag = (...names) => {
    let found = false;
    for (const name of names) {
        const i = args.indexOf(name);
        if (i !== -1) { args.splice(i, 1); found = true; }
    }
    return found;
};
const value = (...names) => {
    for (const name of names) {
        const i = args.indexOf(name);
        if (i === -1) continue;
        const v = args[i + 1];
        if (v === undefined) fail(`missing value for ${name}`);
        args.splice(i, 2);
        return v;
    }
    return null;
};
function fail(message) {
    console.error(`brat-sticker: ${message}`);
    process.exit(1);
}

const HELP = `Usage: brat-sticker "text" [options]
       echo "text" | brat-sticker [options]

  -o, --out <file>      output file; .webp, .png, .jpg or .gif (default brat.webp)
  -a, --animated        words appear one by one
  -g, --green           green background
  -b, --bg <color>      any background color
  -c, --color <color>   text color
  -s, --size <px>       width and height (default 512)
      --pack <name>     sticker pack name
      --author <name>   sticker pack author
      --png, --jpg      PNG or JPEG instead of WebP (static)
      --gif             GIF instead of WebP (animated)
      --emoji-font <f>  color emoji font to use
  -v, --version         show the version
  -h, --help            show this help`;

if (flag('-v', '--version')) {
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    console.log(pkg.version);
    process.exit(0);
}
if (flag('-h', '--help')) {
    console.log(HELP);
    process.exit(0);
}

const animated = flag('-a', '--animated');
const green = flag('-g', '--green');
const png = flag('--png');
const jpg = flag('--jpg', '--jpeg');
const gif = flag('--gif');
const out = value('-o', '--out');
const bg = value('-b', '--bg');
const color = value('-c', '--color');
const size = value('-s', '--size');
const pack = value('--pack');
const author = value('--author');
const emojiFont = value('--emoji-font');

let text = args.join(' ');
if (!text && !process.stdin.isTTY) text = fs.readFileSync(0, 'utf8');
if (!text.trim()) {
    console.log(HELP);
    process.exit(1);
}

try {
    if (emojiFont) setEmojiFont(emojiFont);
    const ext = out ? path.extname(out).slice(1).toLowerCase() : '';
    const wanted = gif ? 'gif' : png ? 'png' : jpg ? 'jpeg' : ({ gif: 'gif', png: 'png', jpg: 'jpeg', jpeg: 'jpeg' })[ext] || 'webp';
    const isAnimated = animated || wanted === 'gif';
    const format = isAnimated && wanted !== 'gif' ? 'webp' : wanted;
    const opts = { animated: isAnimated, background: bg || (green ? 'green' : 'white'), format };
    if (color) opts.color = color;
    if (size) opts.size = Number(size);
    if (pack) opts.pack = pack;
    if (author) opts.author = author;
    const file = out || `brat.${format === 'jpeg' ? 'jpg' : format}`;
    const { bytes } = await bratFile(text, file, opts);
    console.log(`${file} (${Math.round(bytes / 1024)} KB)`);
} catch (e) {
    fail(e.message.replace(/^brat-sticker: /, ''));
}
