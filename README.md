# markdive

[![npm version](https://img.shields.io/npm/v/markdive.svg)](https://www.npmjs.com/package/markdive)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

大規模なMarkdownファイルを階層的・オンデマンドに探索するためのCLIツールです。
AIコーディングエージェントや開発者が、ファイル全体を一度に読み込まず、必要なセクションだけを効率よく参照できます。

## 設計思想

- **段階的開示（Progressive Disclosure）**: まず構造を把握し、必要な箇所だけ掘り下げる
- **構造的アドレッシング（Structured Addressing）**: 見出し階層とセクションIDを軸に現在地を追跡する
- **文脈保全（Context Preservation）**: 行単位ではなくセクション単位で読み、周辺文脈の欠落を避ける
- **軽量・可搬性（Lightweight & Portable）**: 重い依存を増やさず、CLI単体で再現可能な動作を優先する
- **役割分離（Separation of Concerns）**: 本ツールは読み取り・探索に特化し、編集は他ツールに委譲する

詳細な判断背景は [ADR-0003](docs/adr/0003-agent-skill-integration.md) を参照してください。

## インストール

```bash
npm install -g markdive
```

`npx` 経由:

```bash
npx markdive dive README.md
```

## コマンド

### `dive <file>`

ドキュメント構造を段階的に探索します。

```bash
# ルートから depth=2（デフォルト）
markdive dive README.md

# 見出し未所属本文を確認
markdive dive README.md --path 0

# ルートから depth=3
markdive dive README.md --depth 3

# セクション 1.2 から探索（相対 depth）
markdive dive README.md --path 1.2 --depth 2

# JSON出力
markdive dive README.md --json
markdive dive README.md --path 1 --depth 1 --json
```

**オプション:**

| オプション | デフォルト | 説明 |
|---|---|---|
| `--depth <n>` | `2` | 探索する深さ |
| `--path <id>` | なし | 探索起点のパスID（`0` は見出し未所属本文） |
| `--json` | `false` | JSON形式で出力する |

`--path` を指定した場合、`--depth` は「起点からの相対深さ」として扱われます。

`0` は予約パスで、最初の見出しより前にある本文、または見出しを1つも持たない文書全体を指します。

各行の `(文字数 chars, ~推定トークン数 tokens)` は、そのIDを `read --path <id>` で読んだときに出力される本文のサイズです。`read` する前に、読む量を判断できます。

- 子孫セクションの本文を含みます。`--depth` の制限で表示されない子孫も含みます
- `read` のメタデータヘッダーと、`--number` で付く行番号は含みません
- トークン数は、ASCII文字を3.5文字で1トークン、それ以外の文字を1文字で1.1トークンとして計算した目安です。実際の値はモデルや文書の内容によって変わります
- JSON出力では `charCount` と `estimatedTokens` に出力されます

**出力例（テキスト）:**

```
$ markdive dive spec.md
1: Project Overview (3480 chars, ~995 tokens) — High-level introduction to the project
  1.1: Getting Started (1620 chars, ~463 tokens) — How to install and run
  1.2: Usage (1750 chars, ~500 tokens) — Basic usage instructions.
2: API Reference (9100 chars, ~2600 tokens) — The complete API reference.
  2.1: Methods (7700 chars, ~2200 tokens) — List of available methods.
```

**出力例（`--path 1`）:**

```
$ markdive dive spec.md --path 1
1: Project Overview (3480 chars, ~995 tokens) — High-level introduction to the project
  1.1: Getting Started (1620 chars, ~463 tokens) — How to install and run
    1.1.1: Installation (840 chars, ~240 tokens) — Run npm install to install dependencies.
    1.1.2: Configuration (700 chars, ~200 tokens) — Edit the config file as needed.
  1.2: Usage (1750 chars, ~500 tokens) — Basic usage instructions.
    1.2.1: Basic Example (630 chars, ~180 tokens) — Here is a simple example.
    1.2.2: Advanced Example (980 chars, ~280 tokens) — Here is a more advanced example.
```

**出力例（`--json`）:**

```json
$ markdive dive spec.md --json
[
  {
    "kind": "unsectioned",
    "id": "0",
    "summary": "Intro text before the first heading.",
    "charCount": 36,
    "estimatedTokens": 11
  },
  {
    "kind": "section",
    "id": "1",
    "level": 1,
    "title": "Project Overview",
    "summary": "High-level introduction to the project",
    "charCount": 3480,
    "estimatedTokens": 995,
    "hasChildren": true,
    "children": [
      { "kind": "section", "id": "1.1", "level": 2, "title": "Getting Started", "summary": "How to install and run", "charCount": 1620, "estimatedTokens": 463, "hasChildren": true, "children": [] },
      { "kind": "section", "id": "1.2", "level": 2, "title": "Usage", "summary": "Basic usage instructions.", "charCount": 1750, "estimatedTokens": 500, "hasChildren": true, "children": [] }
    ]
  },
  {
    "kind": "section",
    "id": "2",
    "level": 1,
    "title": "API Reference",
    "summary": "The complete API reference.",
    "charCount": 9100,
    "estimatedTokens": 2600,
    "hasChildren": true,
    "children": [
      { "kind": "section", "id": "2.1", "level": 2, "title": "Methods", "summary": "List of available methods.", "charCount": 7700, "estimatedTokens": 2200, "hasChildren": true, "children": [] }
    ]
  }
]
```

**出力例（`--path 1 --json`）:**

```json
$ markdive dive spec.md --path 1 --json
{
  "kind": "section",
  "id": "1",
  "level": 1,
  "title": "Project Overview",
  "summary": "High-level introduction to the project",
  "charCount": 3480,
  "estimatedTokens": 995,
  "hasChildren": true,
  "children": [
    {
      "kind": "section",
      "id": "1.1",
      "level": 2,
      "title": "Getting Started",
      "summary": "How to install and run",
      "charCount": 1620,
      "estimatedTokens": 463,
      "hasChildren": true,
      "children": [
        { "kind": "section", "id": "1.1.1", "level": 3, "title": "Installation", "summary": "Run npm install to install dependencies.", "charCount": 840, "estimatedTokens": 240, "hasChildren": false, "children": [] },
        { "kind": "section", "id": "1.1.2", "level": 3, "title": "Configuration", "summary": "Edit the config file as needed.", "charCount": 700, "estimatedTokens": 200, "hasChildren": false, "children": [] }
      ]
    },
    {
      "kind": "section",
      "id": "1.2",
      "level": 2,
      "title": "Usage",
      "summary": "Basic usage instructions.",
      "charCount": 1750,
      "estimatedTokens": 500,
      "hasChildren": true,
      "children": [
        { "kind": "section", "id": "1.2.1", "level": 3, "title": "Basic Example", "summary": "Here is a simple example.", "charCount": 630, "estimatedTokens": 180, "hasChildren": false, "children": [] },
        { "kind": "section", "id": "1.2.2", "level": 3, "title": "Advanced Example", "summary": "Here is a more advanced example.", "charCount": 980, "estimatedTokens": 280, "hasChildren": false, "children": [] }
      ]
    }
  ]
}
```

**出力例（`--path 0 --json`）:**

```json
$ markdive dive spec.md --path 0 --json
{
  "kind": "unsectioned",
  "id": "0",
  "summary": "Intro text before the first heading.",
  "charCount": 36,
  "estimatedTokens": 11
}
```

### `read <file> [--path <id>] [--number]`

指定セクションとその子孫セクションの本文を、メタデータヘッダー付きで出力します。

```bash
markdive read README.md --path 2.1
markdive read README.md --path 0
markdive read README.md --path 2.1 --number
markdive read README.md --number
```

| オプション | デフォルト | 説明 |
|---|---|---|
| `--path <id>` | なし | 読み込むパスID（`0` は見出し未所属本文） |
| `-n, --number` | `false` | 元Markdownファイルの行番号（1-based）を本文行に付与する |

**出力形式（例）:**

```
---
markdive:
  source: README.md
  path: 2.1
  context: 第2章 > セクション2.1
---

## セクション2.1

本文...
```

`--path 0` を指定した場合は、見出しを再構成せず、見出し未所属本文そのものを出力します。

```text
---
markdive:
  source: spec.md
  path: 0
  context: unsectioned
---

Intro text before the first heading.
```

`--number` を指定した場合、メタデータヘッダーはそのまま、本文行のみ行番号付きで出力します。

```text
---
markdive:
  source: spec.md
  path: 2.1
  context: API Reference > Methods
---

42 ## Methods
43 
44 GET /users
```

## セクションID

各見出しには、ドキュメント内の位置に応じて階層IDが自動付与されます。

| 見出し | ID |
|---|---|
| `# はじめに`（1つ目の`#`） | `1` |
| `## セットアップ`（`#1` 直下の1つ目の`##`） | `1.1` |
| `### インストール`（`1.1` 直下の1つ目の`###`） | `1.1.1` |
| `# 使い方`（2つ目の`#`） | `2` |

## サマリー

見出しの直後にHTMLコメントを置くと、セクションサマリーとして利用されます。

```markdown
## セットアップ
<!-- summary: ツールのインストールと設定方法 -->
```

コメントがない場合は本文先頭（最大50文字）から自動生成されます。

## AIエージェントの典型的な利用フロー

```bash
# 1. 全体を把握
markdive dive large-spec.md --json

# 2. 関心章を掘り下げ
markdive dive large-spec.md --path 3 --depth 2 --json

# 3. 必要箇所を精読
markdive read large-spec.md --path 3.2
```

## 開発

```bash
npm install
npm run build
npm test
npm run lint
```

## 動作要件

- Node.js 16以上

## ライセンス

[MIT](LICENSE) © 2026 Lambda-deep
