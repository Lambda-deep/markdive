#!/usr/bin/env node

import { Command } from "commander";
import { version } from "../package.json";
import { runDive } from "./commands/dive";
import { runRead } from "./commands/read";
import { parseMarkdown } from "./parser";

const program = new Command();

program
    .name("markdive")
    .description("AIエージェントと人間のための階層的Markdownナビゲーター")
    .version(version);

// ---------------------------------------------------------------------------
// dive
// ---------------------------------------------------------------------------
program
    .command("dive <file>")
    .description("ドキュメント構造を段階的に探索して出力する（デフォルト: 深さ2）")
    .option("--json", "JSON形式で出力する", false)
    .option("--path <id>", '探索を開始するパスID（例: "0"、"2"、"1.3"）')
    .option("--depth <n>", "表示する見出しの最大深さ", "2")
    .option("--size", "readで出力される本文の文字数と推定トークン数を表示する", false)
    .action(
        (file: string, options: { json: boolean; path?: string; depth: string; size: boolean }) => {
            const result = parseMarkdown(file);
            runDive(result, {
                depth: parseInt(options.depth, 10),
                json: options.json,
                path: options.path,
                size: options.size,
            });
        },
    );

// ---------------------------------------------------------------------------
// read
// ---------------------------------------------------------------------------
program
    .command("read <file>")
    .description("Markdownファイルの全文、または指定パスのセクション本文を出力する")
    .option("--path <id>", '読み込むパスID（例: "0" または "2.1"）')
    .option("-n, --number", "元ファイルの行番号を表示する", false)
    .action((file: string, options: { path?: string; number: boolean }) => {
        const result = parseMarkdown(file);
        runRead(result, { path: options.path, number: options.number });
    });

program.parse(process.argv);
