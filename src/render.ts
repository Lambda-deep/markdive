import type { Section } from "./types";

/**
 * セクションとその子孫を、`read` が出力する本文の文字列に組み立てます。
 *
 * `dive` のサイズ計算でも使い、表示するサイズを `read` の出力と一致させます。
 */
export function renderSection(section: Section): string {
    const parts = [`${"#".repeat(section.level)} ${section.title}`];

    if (section.content) {
        parts.push(section.content);
    }
    for (const child of section.children) {
        parts.push(renderSection(child));
    }

    return parts.join("\n\n");
}
