import * as path from "node:path";
import { runDive } from "../src/commands/dive";
import { runRead } from "../src/commands/read";
import { parseMarkdown } from "../src/parser";
import { measureSize } from "../src/size";

const fixturePath = (name: string) => path.join(__dirname, "fixtures", name);

// Capture console output helpers
function captureConsole(): { lines: string[]; restore: () => void } {
    const lines: string[] = [];
    const orig = console.log.bind(console);
    console.log = (...args: unknown[]) => {
        lines.push(args.map(String).join(" "));
    };
    return {
        lines,
        restore: () => {
            console.log = orig;
        },
    };
}

// ---------------------------------------------------------------------------
// dive
// ---------------------------------------------------------------------------
describe("runDive – text", () => {
    const result = parseMarkdown(fixturePath("sample.md"));

    test("root + default depth 2 includes levels 1 and 2", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: false });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("1: Project Overview");
        expect(output).toContain("1.1: Getting Started");
        // Level-3 headings should NOT appear
        expect(output).not.toContain("1.1.1:");
    });

    test("root + depth 3 includes level 3", () => {
        const cap = captureConsole();
        runDive(result, { depth: 3, json: false });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("1.1.1: Installation");
    });

    test("summary is included in root text output", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: false });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("High-level introduction to the project");
    });

    test("path only defaults to depth 1 (shows direct children)", () => {
        const cap = captureConsole();
        runDive(result, { path: "1", depth: 1, json: false });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("1: Project Overview");
        expect(output).toContain("1.1: Getting Started");
        expect(output).toContain("1.2: Usage");
        expect(output).not.toContain("1.1.1: Installation");
    });

    test("path + depth 2 includes grandchildren", () => {
        const cap = captureConsole();
        runDive(result, { path: "1", depth: 2, json: false });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("1.1.1: Installation");
        expect(output).toContain("1.2.2: Advanced Example");
    });
});

describe("runDive – unsectioned content", () => {
    const result = parseMarkdown(fixturePath("presection.md"));

    test("root text output prints reserved path 0 before sections", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: false });
        cap.restore();

        expect(cap.lines[0]).toBe("0: This text appears before any heading.");
        expect(cap.lines[1]).toContain("1: First Section");
    });

    test("path 0 text output prints only the unsectioned summary", () => {
        const cap = captureConsole();
        runDive(result, { path: "0", depth: 2, json: false });
        cap.restore();

        expect(cap.lines).toEqual(["0: This text appears before any heading."]);
    });

    test("root JSON output includes a leading unsectioned node", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: true });
        cap.restore();

        const parsed = JSON.parse(cap.lines.join("\n"));
        expect(parsed[0]).toEqual({
            kind: "unsectioned",
            id: "0",
            summary: "This text appears before any heading.",
        });
        expect(parsed[1].kind).toBe("section");
        expect(parsed[1].id).toBe("1");
    });

    test("path 0 JSON output returns a single unsectioned node", () => {
        const cap = captureConsole();
        runDive(result, { path: "0", depth: 2, json: true });
        cap.restore();

        const parsed = JSON.parse(cap.lines.join("\n"));
        expect(parsed).toEqual({
            kind: "unsectioned",
            id: "0",
            summary: "This text appears before any heading.",
        });
    });
});

describe("runDive – section size", () => {
    const result = parseMarkdown(fixturePath("sample.md"));
    const presection = parseMarkdown(fixturePath("presection.md"));

    /** Body that `read --path <id>` prints, without the metadata header. */
    function readBody(id: string): string {
        const cap = captureConsole();
        runRead(result, { path: id });
        cap.restore();
        const output = cap.lines.join("\n");
        return output.slice(output.indexOf("\n---\n\n") + "\n---\n\n".length);
    }

    test("size is omitted from text and JSON output by default", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: false });
        runDive(result, { depth: 2, json: true });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).not.toContain("tokens)");
        expect(output).not.toContain("charCount");
        expect(output).not.toContain("estimatedTokens");
    });

    test("JSON size matches the body printed by read, including hidden descendants", () => {
        const cap = captureConsole();
        runDive(result, { depth: 1, json: true, size: true });
        cap.restore();
        const [node] = JSON.parse(cap.lines.join("\n"));

        expect(node.children).toHaveLength(0);
        expect(readBody("1")).toContain("### Installation");
        expect(node.charCount).toBe(readBody("1").length);
        expect(node.estimatedTokens).toBe(measureSize(readBody("1")).estimatedTokens);
    });

    test("text output shows the size on parents and children between title and summary", () => {
        const cap = captureConsole();
        runDive(result, { path: "1.1", depth: 1, json: false, size: true });
        cap.restore();

        const parent = measureSize(readBody("1.1"));
        const child = measureSize(readBody("1.1.1"));
        expect(cap.lines[0]).toContain(
            `1.1: Getting Started (${parent.charCount} chars, ~${parent.estimatedTokens} tokens) — `,
        );
        expect(cap.lines[1]).toContain(
            `1.1.1: Installation (${child.charCount} chars, ~${child.estimatedTokens} tokens) — `,
        );
    });

    test("path 0 text output shows the size before the summary", () => {
        const cap = captureConsole();
        runDive(presection, { path: "0", depth: 2, json: false, size: true });
        cap.restore();

        expect(cap.lines).toEqual([
            "0: (79 chars, ~23 tokens) — This text appears before any heading.",
        ]);
    });

    test("path 0 JSON output includes the size", () => {
        const cap = captureConsole();
        runDive(presection, { path: "0", depth: 2, json: true, size: true });
        cap.restore();

        expect(JSON.parse(cap.lines.join("\n"))).toEqual({
            kind: "unsectioned",
            id: "0",
            summary: "This text appears before any heading.",
            charCount: 79,
            estimatedTokens: 23,
        });
    });
});

describe("runDive – orphan section indentation", () => {
    const result = parseMarkdown(fixturePath("skipped-level.md"));

    test("orphan section (level 3) is indented by 2 levels", () => {
        const cap = captureConsole();
        runDive(result, { depth: 3, json: false });
        cap.restore();
        // level-3 orphan section should have 4 spaces (2 * (3-1)) of indent
        const orphanLine = cap.lines.find((l) => l.includes("Orphan Section"));
        expect(orphanLine).toBeDefined();
        expect(orphanLine).toMatch(/^ {4}/);
    });

    test("top-level section (level 1) has no indent", () => {
        const cap = captureConsole();
        runDive(result, { depth: 3, json: false });
        cap.restore();
        const topLine = cap.lines.find((l) => l.includes("Top Level"));
        expect(topLine).toBeDefined();
        expect(topLine).toMatch(/^1:/);
    });
});

describe("runDive – JSON", () => {
    const result = parseMarkdown(fixturePath("sample.md"));

    test("root JSON output is parseable and has correct structure", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: true });
        cap.restore();
        const parsed = JSON.parse(cap.lines.join("\n"));
        expect(Array.isArray(parsed)).toBe(true);
        expect(parsed[0].kind).toBe("section");
        expect(parsed[0].id).toBe("1");
        expect(parsed[0].title).toBe("Project Overview");
        expect(Array.isArray(parsed[0].children)).toBe(true);
        expect(parsed[0].children[0].id).toBe("1.1");
    });

    test("root JSON depth=2 does not include level-3 children", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: true });
        cap.restore();
        const parsed = JSON.parse(cap.lines.join("\n"));
        // children of level-2 sections should be empty arrays
        expect(parsed[0].children[0].children).toHaveLength(0);
    });

    test("root JSON hasChildren is true when depth limit hides children", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: true });
        cap.restore();
        const parsed = JSON.parse(cap.lines.join("\n"));
        // 1.1 (Getting Started) has children (1.1.1), but depth=2 hides them
        expect(parsed[0].children[0].hasChildren).toBe(true);
        expect(parsed[0].children[0].children).toHaveLength(0);
    });

    test("root JSON hasChildren is false for leaf sections", () => {
        const cap = captureConsole();
        runDive(result, { depth: 3, json: true });
        cap.restore();
        const parsed = JSON.parse(cap.lines.join("\n"));
        // 1.1.1 (Installation) has no children
        const installation = parsed[0].children[0].children[0];
        expect(installation.id).toBe("1.1.1");
        expect(installation.hasChildren).toBe(false);
        expect(installation.children).toHaveLength(0);
    });
    test("path JSON returns a single section object", () => {
        const cap = captureConsole();
        runDive(result, { path: "1", depth: 1, json: true });
        cap.restore();
        const parsed = JSON.parse(cap.lines.join("\n"));
        expect(Array.isArray(parsed)).toBe(false);
        expect(parsed.kind).toBe("section");
        expect(parsed.id).toBe("1");
        expect(parsed.children).toHaveLength(2);
        expect(parsed.children[0].id).toBe("1.1");
    });

    test("path JSON depth=1 hides grandchildren but keeps hasChildren", () => {
        const cap = captureConsole();
        runDive(result, { path: "1", depth: 1, json: true });
        cap.restore();
        const parsed = JSON.parse(cap.lines.join("\n"));
        expect(parsed.children[0].id).toBe("1.1");
        expect(parsed.children[0].hasChildren).toBe(true);
        expect(parsed.children[0].children).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------
// read
// ---------------------------------------------------------------------------
describe("runRead", () => {
    const result = parseMarkdown(fixturePath("sample.md"));

    test("outputs metadata header with nested markdive block", () => {
        const cap = captureConsole();
        runRead(result, { path: "1.1.1" });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("markdive:");
        expect(output).toContain("  source: sample.md");
        expect(output).toContain("  path: 1.1.1");
        expect(output).toContain("  context: Project Overview > Getting Started > Installation");
    });

    test("outputs section heading and content", () => {
        const cap = captureConsole();
        runRead(result, { path: "1.1.1" });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("### Installation");
        expect(output).toContain("npm install");
    });

    test("top-level section breadcrumb is just its own title", () => {
        const cap = captureConsole();
        runRead(result, { path: "1" });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("  context: Project Overview");
    });
});

describe("runRead – unsectioned content", () => {
    const result = parseMarkdown(fixturePath("presection.md"));

    test("path 0 outputs metadata with unsectioned context and raw content", () => {
        const cap = captureConsole();
        runRead(result, { path: "0" });
        cap.restore();

        const output = cap.lines.join("\n");
        expect(output).toContain("markdive:");
        expect(output).toContain("  source: presection.md");
        expect(output).toContain("  path: 0");
        expect(output).toContain("  context: unsectioned");
        expect(output).toContain("This text appears before any heading.");
        expect(output).toContain("It should not be included in any section.");
        expect(output).not.toContain("# First Section");
    });
});

describe("runRead – line numbers", () => {
    test("path section outputs source line numbers when number=true", () => {
        const result = parseMarkdown(fixturePath("sample.md"));
        const cap = captureConsole();
        runRead(result, { path: "1.1.1", number: true });
        cap.restore();

        const output = cap.lines.join("\n");
        expect(output).toContain("11\t### Installation");
        expect(output).toContain("13\tRun `npm install` to install dependencies.");
    });

    test("path 0 outputs unsectioned source line numbers when number=true", () => {
        const result = parseMarkdown(fixturePath("presection.md"));
        const cap = captureConsole();
        runRead(result, { path: "0", number: true });
        cap.restore();

        const output = cap.lines.join("\n");
        expect(output).toContain("1\tThis text appears before any heading.");
        expect(output).toContain("2\tIt should not be included in any section.");
    });

    test("full document outputs from contentStartLine to EOF when number=true", () => {
        const result = parseMarkdown(fixturePath("noheadings.md"));
        const cap = captureConsole();
        runRead(result, { number: true });
        cap.restore();

        const output = cap.lines.join("\n");
        expect(output).toContain("1\tThis file contains only paragraph text.");
        expect(output).toContain("5\tJust regular prose content.");
    });

    test("full document with front matter starts line numbers from contentStartLine", () => {
        const result = parseMarkdown(fixturePath("frontmatter.md"));
        const cap = captureConsole();
        runRead(result, { number: true });
        cap.restore();

        const output = cap.lines.join("\n");
        // contentStartLine=7: 出力行番号は7から始まり、フロントマター行(1-6)は含まれない
        expect(output).toContain(" 8\t# Installation Guide");
        expect(output).not.toContain("1\t---");
        expect(output).not.toContain("6\t---");
    });

    test("metadata header lines do not have line number prefix when number=true", () => {
        const result = parseMarkdown(fixturePath("sample.md"));
        const cap = captureConsole();
        runRead(result, { path: "1.1.1", number: true });
        cap.restore();

        const output = cap.lines.join("\n");
        // メタデータヘッダーは行番号なし（設計§2.1: "メタデータヘッダーは非番号のまま出力する"）
        expect(output).toMatch(/^---$/m);
        expect(output).toMatch(/^markdive:$/m);
        expect(output).not.toMatch(/^\d+\t---/m);
        expect(output).not.toMatch(/^\d+\tmarkdive:/m);
    });
});

describe("runDive – unsectioned summary formatting", () => {
    const result = parseMarkdown(fixturePath("link-summary.md"));

    test("path 0 text output keeps the link label only in summary", () => {
        const cap = captureConsole();
        runDive(result, { path: "0", depth: 2, json: false });
        cap.restore();

        expect(cap.lines).toEqual(["0: Intro with guide link before any heading."]);
    });

    test("path 0 JSON output keeps the link label only in summary", () => {
        const cap = captureConsole();
        runDive(result, { path: "0", depth: 2, json: true });
        cap.restore();

        const parsed = JSON.parse(cap.lines.join("\n"));
        expect(parsed).toEqual({
            kind: "unsectioned",
            id: "0",
            summary: "Intro with guide link before any heading.",
        });
    });
});

// ---------------------------------------------------------------------------
// Front matter display
// ---------------------------------------------------------------------------
describe("runDive – front matter display", () => {
    const result = parseMarkdown(fixturePath("frontmatter.md"));

    test("front matter block is printed before sections", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: false });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("title: Installation Guide");
        expect(output).toContain("author: Lambda-deep");
        expect(output).toContain("version: 2");
        expect(output).toContain("draft: false");
    });

    test("front matter delimiters are printed", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: false });
        cap.restore();
        // First and last line of the front matter block should be ---
        const idx = cap.lines.indexOf("---");
        expect(idx).toBe(0);
    });

    test("sections are printed after front matter block", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: false });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("1: Installation Guide");
    });

    test("JSON output is not affected by front matter", () => {
        const cap = captureConsole();
        runDive(result, { depth: 2, json: true });
        cap.restore();
        const parsed = JSON.parse(cap.lines.join("\n"));
        expect(Array.isArray(parsed)).toBe(true);
        expect(parsed[0].id).toBe("1");
    });
});

describe("runRead – front matter in metadata header", () => {
    const result = parseMarkdown(fixturePath("frontmatter.md"));

    test("front matter keys appear verbatim before markdive block", () => {
        const cap = captureConsole();
        runRead(result, { path: "1" });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("title: Installation Guide");
        expect(output).toContain("author: Lambda-deep");
    });

    test("markdive nested block contains source/path/context", () => {
        const cap = captureConsole();
        runRead(result, { path: "1" });
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("markdive:");
        expect(output).toContain("  source: frontmatter.md");
        expect(output).toContain("  path: 1");
        expect(output).toContain("  context: Installation Guide");
    });

    test("no collision: front matter keys do not duplicate markdive fields", () => {
        const cap = captureConsole();
        runRead(result, { path: "1" });
        cap.restore();
        // "source:"/"path:"/"context:" at top-level should NOT appear (only indented under markdive:)
        const topLevelConflicts = cap.lines.filter((l) => /^(source|path|context):/.test(l));
        expect(topLevelConflicts).toHaveLength(0);
    });

    test("no front matter section when file has none", () => {
        const sampleResult = parseMarkdown(fixturePath("sample.md"));
        const cap = captureConsole();
        runRead(sampleResult, { path: "1" });
        cap.restore();
        // Only markdive: block and --- delimiters should appear before the section content
        const headerEnd = cap.lines.lastIndexOf("---");
        const headerContent = cap.lines.slice(1, headerEnd);
        // Should be exactly: "markdive:", "  source: ...", "  path: ...", "  context: ..."
        expect(headerContent).toHaveLength(4);
        expect(headerContent[0]).toBe("markdive:");
    });
});

// ---------------------------------------------------------------------------
// read – --path 省略時の全文出力
// ---------------------------------------------------------------------------
describe("runRead – full document (no --path)", () => {
    test("noheadings.md: metadata header has path=(full) and context=(full document)", () => {
        const result = parseMarkdown(fixturePath("noheadings.md"));
        const cap = captureConsole();
        runRead(result, {});
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("  path: (full)");
        expect(output).toContain("  context: (full document)");
    });

    test("noheadings.md: full prose content is output", () => {
        const result = parseMarkdown(fixturePath("noheadings.md"));
        const cap = captureConsole();
        runRead(result, {});
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("This file contains only paragraph text.");
        expect(output).toContain("Just regular prose content.");
    });

    test("sample.md: all top-level sections are output", () => {
        const result = parseMarkdown(fixturePath("sample.md"));
        const cap = captureConsole();
        runRead(result, {});
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("# Project Overview");
        expect(output).toContain("## Getting Started");
        expect(output).toContain("### Installation");
    });

    test("presection.md: unsectioned content is output before the first heading", () => {
        const result = parseMarkdown(fixturePath("presection.md"));
        const cap = captureConsole();
        runRead(result, {});
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output.indexOf("This text appears before any heading.")).toBeLessThan(
            output.indexOf("# First Section"),
        );
    });

    test("empty.md: only metadata header is output, no content lines", () => {
        const result = parseMarkdown(fixturePath("empty.md"));
        const cap = captureConsole();
        runRead(result, {});
        cap.restore();
        const output = cap.lines.join("\n");
        expect(output).toContain("  path: (full)");
        // 区切り行 "---" 以外のコンテンツ行がないこと
        const contentLines = cap.lines.filter((l) => l !== "---" && l !== "");
        expect(contentLines.every((l) => l.startsWith(" ") || l === "markdive:")).toBe(true);
    });

    test("empty path string: falls through to not-found instead of full document output", () => {
        const result = parseMarkdown(fixturePath("sample.md"));
        const origError = console.error.bind(console);
        const origExit = process.exit.bind(process);
        const errorLines: string[] = [];
        console.error = (...args: unknown[]) => {
            errorLines.push(args.map(String).join(" "));
        };
        process.exit = ((code?: number) => {
            throw new Error(`EXIT:${code}`);
        }) as typeof process.exit;

        try {
            expect(() => runRead(result, { path: "" })).toThrow("EXIT:1");
        } finally {
            console.error = origError;
            process.exit = origExit;
        }

        expect(errorLines).toContain('Error: Section "" not found.');
    });
});
