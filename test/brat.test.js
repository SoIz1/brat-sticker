import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { brat, bratAnimated, bratFile, cleanText, animationSteps } from '../index.js';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
fs.mkdirSync(OUT, { recursive: true });
const save = (name, buf) => fs.writeFileSync(path.join(OUT, name), buf);

test('cleanText', () => {
    assert.equal(cleanText('  Hola   MUNDO \r\n\n\n\nfin '), 'hola mundo\n\nfin');
    assert.equal(cleanText('Hola', { lowercase: false }), 'Hola');
});

test('animationSteps: one word goes letter by letter', () => {
    const steps = animationSteps('hola');
    assert.deepEqual(steps.map(s => s.text), ['h', 'ho', 'hol', 'hola']);
});

test('animationSteps: several words go word by word', () => {
    const steps = animationSteps('esto es brat');
    assert.deepEqual(steps.map(s => s.text), ['esto', 'esto es', 'esto es brat']);
});

test('static webp and png', async () => {
    const webp = await brat('esto es un brat 💚', { pack: 'Test', author: 'brat-sticker' });
    const meta = await sharp(webp).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.width, 512);
    assert.ok(webp.includes(Buffer.from('sticker-pack-name')), 'has sticker metadata');
    save('static.webp', webp);

    const png = await brat('fondo verde', { background: 'green', format: 'png' });
    assert.equal((await sharp(png).metadata()).format, 'png');
    save('green.png', png);
});

test('animated webp fits in 480 KB', async () => {
    const text = 'cuando dices que vas a dormir temprano y son las cuatro de la mañana otra vez 😭';
    const buf = await bratAnimated(text);
    const meta = await sharp(buf, { animated: true }).metadata();
    assert.ok(meta.pages > 1, 'has several frames');
    assert.ok(buf.length <= 480 * 1024, `size ${buf.length}`);
    save('animated.webp', buf);
});

test('rejects empty and too long text', async () => {
    await assert.rejects(brat('   '));
    await assert.rejects(brat('a'.repeat(301)));
});

test('abort signal cancels the animation', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    await assert.rejects(bratAnimated('hola mundo', { signal: ctrl.signal }));
    await assert.rejects(brat('hola mundo', { signal: ctrl.signal }));
});

test('custom size and jpeg', async () => {
    const big = await brat('para redes sociales', { size: 1080, format: 'jpeg' });
    const meta = await sharp(big).metadata();
    assert.equal(meta.format, 'jpeg');
    assert.equal(meta.width, 1080);
    assert.equal(meta.height, 1080);
    save('big.jpg', big);
    await assert.rejects(brat('hola', { size: 10 }));
    await assert.rejects(bratAnimated('hola', { size: 2048 }));
});

test('animated gif', async () => {
    const gif = await bratAnimated('esto sale en gif', { format: 'gif', size: 400, background: 'green' });
    const meta = await sharp(gif, { animated: true }).metadata();
    assert.equal(meta.format, 'gif');
    assert.equal(meta.width, 400);
    assert.ok(meta.pages > 1);
    save('animated.gif', gif);
});

test('bratFile writes static and animated files', async () => {
    const still = await bratFile('al archivo', path.join(OUT, 'file.png'), { format: 'png' });
    assert.equal((await sharp(still.file).metadata()).format, 'png');
    assert.equal(fs.statSync(still.file).size, still.bytes);

    const anim = await bratFile('al archivo animado', path.join(OUT, 'file-anim.webp'), { animated: true });
    assert.ok((await sharp(anim.file, { animated: true }).metadata()).pages > 1);
});

test('cli: text from stdin, options and version', () => {
    const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'brat.js');
    const out = path.join(OUT, 'cli.webp');
    execFileSync(process.execPath, [cli, '-o', out, '-c', '#ff0066', '--pack', 'Mi pack', '--author', 'yo'], { input: 'desde la terminal' });
    const buf = fs.readFileSync(out);
    assert.ok(buf.includes(Buffer.from('Mi pack')));

    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.equal(execFileSync(process.execPath, [cli, '--version']).toString().trim(), pkg.version);
});
