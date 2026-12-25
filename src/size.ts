import type { ContentSize } from "./types";

/** ASCII文字1つあたりの推定トークン数（英文・コード・記号の平均）。 */
const TOKENS_PER_ASCII_CHAR = 1 / 3.5;

/** 非ASCII文字1つあたりの推定トークン数（日本語の平均）。 */
const TOKENS_PER_NON_ASCII_CHAR = 1.1;

/**
 * テキストの文字数と推定トークン数を計算します。
 *
 * 文字数はUnicodeコードポイント単位で数えます。トークン数はトークナイザーに
 * 依存せず文字種から推定するため、実際の値とは差があります。
 */
export function measureSize(text: string): ContentSize {
    let ascii = 0;
    let nonAscii = 0;
    // for...of は1文字ごとに文字列を生成して遅いため、コードユニットを直接調べる。
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if (code < 0x80) {
            ascii++;
        } else if (code < 0xdc00 || code > 0xdfff) {
            // サロゲートペアは上位側だけを数えて1文字とする。
            nonAscii++;
        }
    }

    return {
        charCount: ascii + nonAscii,
        estimatedTokens: Math.ceil(
            ascii * TOKENS_PER_ASCII_CHAR + nonAscii * TOKENS_PER_NON_ASCII_CHAR,
        ),
    };
}
