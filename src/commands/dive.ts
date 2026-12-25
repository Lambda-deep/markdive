import { findSection } from "../parser";
import { renderSection } from "../render";
import { measureSize } from "../size";
import { buildAutoSummary } from "../summary";
import type {
    ContentSize,
    DiveNodeJSON,
    ParsedDocument,
    Section,
    SectionDiveNodeJSON,
} from "../types";

/** dive コマンドのオプション。 */
export interface DiveOptions {
    depth: number;
    json: boolean;
    path?: string;
    /** `read` で出力される本文の文字数と推定トークン数を付ける。 */
    size?: boolean;
}

/**
 * `dive` コマンドを実行します。
 *
 * ルート全体、または `options.path` で指定されたセクションを起点に、
 * `depth` で指定された階層まで構造を出力します。
 */
export function runDive(result: ParsedDocument, options: DiveOptions): void {
    const withSize = options.size ?? false;
    if (options.path) {
        if (options.path === "0") {
            const unsectionedNode = toUnsectionedNode(result.unsectionedContent, withSize);
            if (!unsectionedNode) {
                console.error('Error: Unsectioned content "0" not found.');
                process.exit(1);
            }

            if (options.json) {
                console.log(JSON.stringify(unsectionedNode, null, 2));
            } else {
                printUnsectioned(unsectionedNode);
            }
            return;
        }

        const section = findSection(result, options.path);
        if (!section) {
            console.error(`Error: Section "${options.path}" not found.`);
            process.exit(1);
        }

        const maxLevel = section.level + options.depth;
        if (options.json) {
            console.log(JSON.stringify(toJSON(section, maxLevel, withSize), null, 2));
            return;
        }

        printSection(section, maxLevel, withSize);
        return;
    }

    if (options.json) {
        const output: DiveNodeJSON[] = [];
        const unsectionedNode = toUnsectionedNode(result.unsectionedContent, withSize);
        if (unsectionedNode) {
            output.push(unsectionedNode);
        }
        output.push(...result.sections.map((section) => toJSON(section, options.depth, withSize)));
        console.log(JSON.stringify(output, null, 2));
    } else {
        // フロントマターが存在する場合は先頭に表示する
        if (result.frontMatter && Object.keys(result.frontMatter).length > 0) {
            console.log("---");
            for (const [key, value] of Object.entries(result.frontMatter)) {
                console.log(`${key}: ${value}`);
            }
            console.log("---");
        }
        const unsectionedNode = toUnsectionedNode(result.unsectionedContent, withSize);
        if (unsectionedNode) {
            printUnsectioned(unsectionedNode);
        }
        for (const section of result.sections) {
            printSection(section, options.depth, withSize);
        }
    }
}

// ---------------------------------------------------------------------------
// ユーティリティ関数
// ---------------------------------------------------------------------------

function printSection(section: Section, maxLevel: number, withSize: boolean): void {
    if (section.level > maxLevel) {
        return;
    }

    const prefix = "  ".repeat(section.level - 1);
    const summaryPart = section.summary ? ` — ${section.summary}` : "";
    const sizePart = withSize ? ` ${formatSize(measureSize(renderSection(section)))}` : "";
    console.log(`${prefix}${section.id}: ${section.title}${sizePart}${summaryPart}`);

    for (const child of section.children) {
        printSection(child, maxLevel, withSize);
    }
}

function printUnsectioned(node: Extract<DiveNodeJSON, { kind: "unsectioned" }>): void {
    if (node.charCount !== undefined && node.estimatedTokens !== undefined) {
        const size = formatSize({
            charCount: node.charCount,
            estimatedTokens: node.estimatedTokens,
        });
        const summaryPart = node.summary ? ` — ${node.summary}` : "";
        console.log(`${node.id}: ${size}${summaryPart}`);
        return;
    }

    const summaryPart = node.summary ? `: ${node.summary}` : ":";
    console.log(`${node.id}${summaryPart}`);
}

function formatSize(size: ContentSize): string {
    return `(${size.charCount} chars, ~${size.estimatedTokens} tokens)`;
}

function toJSON(section: Section, maxLevel: number, withSize: boolean): SectionDiveNodeJSON {
    return {
        kind: "section",
        id: section.id,
        level: section.level,
        title: section.title,
        summary: section.summary,
        ...(withSize ? measureSize(renderSection(section)) : {}),
        hasChildren: section.children.length > 0,
        children:
            section.level < maxLevel
                ? section.children.map((c) => toJSON(c, maxLevel, withSize))
                : [],
    };
}

function toUnsectionedNode(
    content: string | undefined,
    withSize: boolean,
): Extract<DiveNodeJSON, { kind: "unsectioned" }> | null {
    if (!content) {
        return null;
    }

    return {
        kind: "unsectioned",
        id: "0",
        summary: buildAutoSummary(content.split("\n")),
        ...(withSize ? measureSize(content) : {}),
    };
}
