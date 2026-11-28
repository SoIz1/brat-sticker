export interface BratOptions {
    /** 'white', 'green' or any CSS color. Default 'white'. */
    background?: 'white' | 'green' | (string & {});
    /** Text color. Default '#000000'. */
    color?: string;
    /** Lowercase the text like the original style. Default true. */
    lowercase?: boolean;
    /** Width and height in pixels. Default 512 (WhatsApp sticker size). Up to 2048, or 1024 animated. */
    size?: number;
    /** Blur radius at 512 px; scales with `size`. Default 2.2. */
    blur?: number;
    /** Maximum characters. Default 300. */
    maxChars?: number;
    /** Add WhatsApp sticker metadata to WebP output. Default true. */
    metadata?: boolean;
    /** Sticker pack name. */
    pack?: string;
    /** Sticker pack author. */
    author?: string;
    /** Sticker pack id. Default 'brat-sticker'. */
    packId?: string;
    /** Emojis attached to the sticker. Default ['🟩']. */
    emojis?: string[];
}

export interface BratStaticOptions extends BratOptions {
    /** Default 'webp'. */
    format?: 'webp' | 'png' | 'jpeg';
    /** WebP quality (default 80) or JPEG quality (default 90). */
    quality?: number;
    /** Cancel the render. */
    signal?: AbortSignal;
}

export interface BratAnimatedOptions extends BratOptions {
    /** 'webp' (sticker) or 'gif' (Discord, Telegram, web…). Default 'webp'. */
    format?: 'webp' | 'gif';
    /** Lower the quality until the file fits. Default 491520 (480 KB) for WebP, no limit for GIF. */
    maxBytes?: number;
    /** Cancel the render. */
    signal?: AbortSignal;
}

export interface BratFileOptions extends Omit<BratStaticOptions, 'format'>, Omit<BratAnimatedOptions, 'format'> {
    /** Render the animated version. Default false. */
    animated?: boolean;
    /** 'webp', 'png' or 'jpeg' when static; 'webp' or 'gif' when animated. */
    format?: 'webp' | 'png' | 'jpeg' | 'gif';
}

export interface AnimationStep {
    text: string;
    ms: number;
    page: number;
}

export const MAX_CHARS: number;
export const MAX_SIZE: number;
export const MAX_ANIMATED_SIZE: number;
export const BACKGROUNDS: Readonly<{ white: string; green: string }>;

export function brat(text: string, opts?: BratStaticOptions): Promise<Buffer>;
export function bratAnimated(text: string, opts?: BratAnimatedOptions): Promise<Buffer>;
export function bratFile(text: string, file: string, opts?: BratFileOptions): Promise<{ file: string; bytes: number }>;
export function setEmojiFont(file: string): void;
export function cleanText(text: string, opts?: { lowercase?: boolean }): string;
export function animationSteps(text: string, sizeOf?: ((t: string) => number) | null): AnimationStep[];
export function addStickerMetadata(
    buffer: Buffer,
    opts?: { pack?: string; author?: string; packId?: string; emojis?: string[] }
): Promise<Buffer>;

export default brat;
