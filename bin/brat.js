#!/usr/bin/env node
import fs from 'node:fs';
import { brat, bratAnimated, setEmojiFont } from '../index.js';

const args = process.argv.slice(2);
const flag = (name) => {
    const i = args.indexOf(name);
    if (i === -1) return false;
    args.splice(i, 1);
    return true;
};
const value = (name) => {
    const i = args.indexOf(name);
    if (i === -1) return null;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
};

if (flag('-h') || flag('--help') || !args.length) {
    console.log(`Usage: brat-sticker "text" [options]

  -o, --out <file>      output file (default brat.webp / brat.png)
  -a, --animated        words appear one by one
  -g, --green           green background
  -b, --bg <color>      any background color
      --png             PNG instead of WebP (static only)
      --emoji-font <f>  color emoji font to use`);
    process.exit(args.length ? 0 : 1);
}

const animated = flag('-a') || flag('--animated');
const green = flag('-g') || flag('--green');
const png = flag('--png');
const out = value('-o') || value('--out');
const bg = value('-b') || value('--bg');
const emojiFont = value('--emoji-font');
const text = args.join(' ');

if (emojiFont) setEmojiFont(emojiFont);
const opts = { background: bg || (green ? 'green' : 'white') };
const buffer = animated ? await bratAnimated(text, opts) : await brat(text, { ...opts, format: png ? 'png' : 'webp' });
const file = out || (png && !animated ? 'brat.png' : 'brat.webp');
fs.writeFileSync(file, buffer);
console.log(`${file} (${Math.round(buffer.length / 1024)} KB)`);
