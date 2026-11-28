#!/usr/bin/env node
import fs from 'node:fs';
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

  -o, --out <file>      output file (default brat.webp / brat.png)
  -a, --animated        words appear one by one
  -g, --green           green background
  -b, --bg <color>      any background color
  -c, --color <color>   text color
      --pack <name>     sticker pack name
      --author <name>   sticker pack author
      --png             PNG instead of WebP (static only)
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
const out = value('-o', '--out');
const bg = value('-b', '--bg');
const color = value('-c', '--color');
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
    const opts = {
        animated,
        background: bg || (green ? 'green' : 'white'),
        format: png && !animated ? 'png' : 'webp'
    };
    if (color) opts.color = color;
    if (pack) opts.pack = pack;
    if (author) opts.author = author;
    const file = out || (opts.format === 'png' ? 'brat.png' : 'brat.webp');
    const { bytes } = await bratFile(text, file, opts);
    console.log(`${file} (${Math.round(bytes / 1024)} KB)`);
} catch (e) {
    fail(e.message.replace(/^brat-sticker: /, ''));
}
