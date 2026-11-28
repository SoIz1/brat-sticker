# brat-sticker

Imágenes estilo **brat** (fijas y animadas) generadas en tu propio código: sin APIs externas, sin esperas y sin límites de uso. Sirven para bots de WhatsApp, Discord o Telegram, para publicar en redes, para una web o para la terminal.

*Brat-style images (static and animated) generated locally, no external API: stickers, GIFs, PNG or JPEG for any project. [English below](#english).*

- La letra se ajusta sola al tamaño más grande que cabe y los renglones van justificados, como el original.
- **Animado**: las palabras aparecen una por una y la letra se va achicando; si el texto es largo, sigue en otra "hoja".
- Una sola palabra se anima letra por letra.
- Emoji a color, saltos de línea respetados y palabras larguísimas partidas en vez de dejar la letra diminuta.
- Salida en WebP, PNG o JPEG; el animado, en WebP o GIF.
- Del tamaño que quieras: 512 px de fábrica (el de los stickers), 1080 px para redes, hasta 2048 px.
- Para stickers: el WebP lleva los datos del paquete (nombre y autor) y el animado baja su calidad solo hasta pesar menos de 480 KB, el límite de WhatsApp.

## Instalación

```bash
npm install brat-sticker
```

Requiere Node 18.17 o más nuevo.

## Uso

```js
import { brat, bratAnimated } from 'brat-sticker';

const sticker = await brat('esto es un brat');                       // WebP 512×512
const verde   = await brat('fondo verde', { background: 'green' });
const png     = await brat('como imagen', { format: 'png' });
const animado = await bratAnimated('las palabras salen una por una');
const gif     = await bratAnimated('para discord', { format: 'gif' });
const post    = await brat('para instagram', { size: 1080, format: 'jpeg' });

await bratFile('directo a un archivo', 'brat.webp', { animated: true });
```

### Bot de WhatsApp (Baileys)

```js
import { brat, bratAnimated } from 'brat-sticker';

const texto = args.join(' ');
const webp = await bratAnimated(texto, { pack: 'Mi Bot', author: 'yo' });
await sock.sendMessage(m.key.remoteJid, { sticker: webp }, { quoted: m });
```

### Bot de Discord (discord.js)

```js
import { AttachmentBuilder } from 'discord.js';
import { bratAnimated } from 'brat-sticker';

const gif = await bratAnimated(texto, { format: 'gif', size: 320 });
await message.reply({ files: [new AttachmentBuilder(gif, { name: 'brat.gif' })] });
```

### Servidor web

```js
import http from 'node:http';
import { brat } from 'brat-sticker';

http.createServer(async (req, res) => {
    const texto = new URL(req.url, 'http://x').searchParams.get('t') || 'brat';
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(await brat(texto, { format: 'png' }));
}).listen(3000); // http://localhost:3000/?t=hola
```

### CommonJS

El paquete es ESM. Desde un proyecto con `require`:

```js
const { brat } = await import('brat-sticker');
// En Node 22.12 o más nuevo también funciona: const { brat } = require('brat-sticker');
```

## Emoji

Los emoji necesitan una fuente de emoji a color. El paquete busca sola la del sistema (Noto Color Emoji en Linux, Apple Color Emoji en macOS, Segoe UI Emoji en Windows). En un servidor sin ninguna (como muchos hosting de bots), descarga [Noto Color Emoji](https://github.com/googlefonts/noto-emoji/raw/main/fonts/NotoColorEmoji.ttf) (licencia OFL) y dile dónde está:

```js
import { setEmojiFont } from 'brat-sticker';
setEmojiFont('./fonts/NotoColorEmoji.ttf');
```

Sin fuente de emoji, el texto sale bien, pero los emoji no se ven.

## Opciones

| Opción | Por defecto | |
|---|---|---|
| `background` | `'white'` | `'white'`, `'green'` o cualquier color CSS (`'#ff66cc'`) |
| `color` | `'#000000'` | color del texto |
| `lowercase` | `true` | pasar el texto a minúsculas, como el original |
| `size` | `512` | ancho y alto en píxeles (64 a 2048; animado hasta 1024) |
| `blur` | `2.2` | desenfoque (crece con `size`) |
| `maxChars` | `300` | más largo lanza un error |
| `format` | `'webp'` | `brat()`: `'webp'`, `'png'` o `'jpeg'`; `bratAnimated()`: `'webp'` o `'gif'` |
| `quality` | `80` | solo `brat()`: calidad del WebP (del JPEG, 90) |
| `metadata` | `true` | agregar los datos del paquete de stickers al WebP |
| `pack`, `author` | `''` | nombre y autor del paquete de stickers |
| `packId` | `'brat-sticker'` | id del paquete |
| `emojis` | `['🟩']` | emoji del sticker |
| `maxBytes` | `491520` | solo `bratAnimated()`: peso máximo (en GIF, sin límite si no lo pones) |
| `signal` | | `AbortSignal` para cancelar |
| `animated` | `false` | solo `bratFile()`: generar el animado |

Si tu bot genera muchas animaciones a la vez, ponlas en una fila (por ejemplo con `p-limit`): cada animado ocupa la CPU unos cientos de milisegundos.

### Otras funciones

- `bratFile(texto, ruta, opciones)`: lo genera y lo guarda; devuelve `{ file, bytes }`.
- `cleanText(texto, { lowercase })`: el texto como lo va a dibujar.
- `animationSteps(texto)`: lo que muestra cada cuadro del animado.
- `addStickerMetadata(webp, { pack, author, packId, emojis })`: agrega los datos del paquete a cualquier WebP.
- `BACKGROUNDS`, `MAX_CHARS`.

## Línea de comandos

```bash
npx brat-sticker "hola mundo"                  # brat.webp
npx brat-sticker "hola mundo" --png            # brat.png
npx brat-sticker "hola mundo" -a -g -o hola.webp   # animado, fondo verde
npx brat-sticker "hola mundo" -o hola.gif          # GIF animado
npx brat-sticker "hola mundo" -s 1080 -o post.jpg  # 1080×1080 para redes
npx brat-sticker "rosa" -c "#ff0066" --pack "Mi pack" --author yo
echo "desde otro programa" | npx brat-sticker -a
```

`npx brat-sticker --help` muestra todas las opciones.

## Novedades

**1.2.0**
- Opción `size` para cualquier tamaño (por ejemplo 1080 para redes).
- Animado en GIF (`format: 'gif'`) y fijo en JPEG (`format: 'jpeg'`).
- En la terminal, `--size`, `--gif` y `--jpg`; el formato también sale de la extensión del archivo (`-o hola.gif`).

**1.1.0**
- `bratFile()` genera el sticker y lo guarda en un archivo en un solo paso.
- `brat()` también acepta `signal` para cancelar.
- En la terminal: `--color`, `--pack`, `--author`, `--version` y el texto se puede pasar por la entrada estándar.

## English

```js
import { brat, bratAnimated, setEmojiFont } from 'brat-sticker';

const sticker = await brat('this is brat', { background: 'green' });       // 512×512 WebP sticker
const animated = await bratAnimated('words appear one by one');             // animated WebP ≤ 480 KB
const gif = await bratAnimated('for discord', { format: 'gif' });            // animated GIF
const post = await brat('for social media', { size: 1080, format: 'jpeg' }); // 1080×1080 JPEG
```

Use it in WhatsApp, Discord or Telegram bots, web servers, scripts or the command line. Text auto-fits at the largest size, lines are justified and emoji are supported (point `setEmojiFont` to a color emoji font such as Noto Color Emoji if your server has none). WebP output carries WhatsApp sticker pack metadata. See the options table above.

## Licencia

Código: MIT. La fuente incluida (Arimo, `fonts/Arimo-Regular.ttf`) es de Google y va con la SIL Open Font License 1.1 (`fonts/OFL.txt`).

Este paquete no tiene relación con Charli XCX ni con su álbum; solo imita el estilo visual que se volvió meme.
