# AI エージェント向け作業ルール

## 基本方針

- このリポジトリはビルド不要の静的サイトです。日常の UI・導線改善では、対象の HTML、`site/css/style.css`、`site/css/labels.css`、対象画面に対応する JavaScript だけを読みます。
- まず変更対象をファイル名で特定し、関係のないテーマやデータをまとめて読みません。
- 1回の作業は小さく切ります。例：ヘッダーだけ、ウィザードの進捗表示だけ、1画面の入力導線だけ。
- 既定の除外対象は [.claudeignore](./.claudeignore) と [.cursorignore](./.cursorignore) を参照してください。必要なデータは、対象ファイル名と読む理由をプロンプトに明記して明示的に読みます。

## フォルダ構成

- `site/`：公開するものすべて（Vercel の outputDirectory）。URL は `site/` からの相対（例：`site/js/wizard.js` → `/js/wizard.js`）
  - `site/*.html`・`site/<テーマ>/`：ページ（テーマのページのうち make・labels は `templates/` から `node scripts/tools/pages.js` で作る。ヘッダーのテーマ切り替えとフッターの GitHub への案内も、全ページ分を同じスクリプトでそろえる）
  - `site/js/`：ページの JavaScript、`site/css/`：スタイル
  - `site/data/`：自治体・議会のデータ、`site/themes/`：テーマごとの文面・参考資料
  - `site/fonts/`・`site/vendor/`：PDF用のフォントとライブラリ
- `api/`：Vercel の関数（`/api/...`）
- `templates/`：テーマのページのひな形、`scripts/`：データやページを作る道具、`test/`：テスト
- `ai/`：ほかの AI に渡すための文面データ（`node scripts/data/export-ai.js`）
- `supabase/`：データベースの定義、`sources/`：保存した資料（Git に入れない）
- `.claude/skills/`：Claude Code 用の手順。`jichitai-research`（議会・自治体の受け付け方を公式サイトで調べて足す）、`speed`（ページを軽く・速くする）
- `docs/`：案内は [docs/README.md](./docs/README.md)。`設計/`（設計・方針・訳）、`調査/`（調べた結果と調べきれていない一覧）、`TODO/`（背景のメモ。やることは GitHub Issues が正本）、`見本/`（文面の見本）
- `docs/非公開/`：運営者の手元だけに置くもの（Git に入れない）。運営費・スポンサーの検討、ほかの AI への依頼と返事、外部レビュー用の資料、投稿の下書き。公開してよいか迷う内部のメモはここに書く

## 通常読んでよいファイル

- 画面：対象の `*.html`、`site/css/style.css`、`site/css/labels.css`
- UI・フロー：`site/js/` の `app.js`、`common.js`、`petition.js`、`wizard.js`、`places.js`、`shop.js`、`postage.js`、`report.js`
- テーマの見た目・定型文：対象テーマの `theme.js`、`template.js`、`shop.js`
- 仕様・編集案内：`site/data/README.md`、`docs/` の話題別フォルダ（[docs/README.md](docs/README.md)）の設計、`package.json`

## 通常読まないファイル

- 大きな自動生成データ：`site/data/councils.js`、`sites.js`、`tel.js`、`offices.js`、`access.js`、`kana.js`
- 長いテーマ別文面：`site/themes/*/asks-national.js`、`site/themes/*/asks-local.js`
- 実行時ライブラリ：`site/vendor/`
- 上記は構造確認や特定データの修正など、必要な作業で対象を明示された場合だけ読みます。構造の概要は [docs/開発/設計/data-structure.md](./docs/開発/設計/data-structure.md) を先に参照します。

## レビューとリファクタ

- 実装した担当（AI）以外が、PR をレビューする。レビューで出た「直すべきもの」は、マージの前に直す。
- リポジトリの構成は、良い実装ができ、かつトークンを減らせるものにする。作業しやすいように構成を変えてよいが、既存の URL は壊さない（`site/` からの相対パスが URL なので、移すときは [vercel.json](./vercel.json) のリダイレクトなどで残す。`npm test` の redirects が確かめる）。
- PR の番号が5の倍数のとき、その PR でリファクタを行う（中身を変えずに、重複・巨大ファイル・読みにくい構成を整える）。担当は毎回変え、Muse → Claude → Gemini → Copilot → OpenCode の順に回す（CopilotとOpenCodeは2026-12-29に追加。OpenCodeは無料枠のみで使う）。レビューや意見聞きでも、実装担当以外としてCopilot・OpenCodeを使ってよい。担当が利用上限などで使えないときは次の担当が代行し、回す順はその次の担当に進める。次回は PR #1420（担当：Muse）。#1415 は担当の OpenCode をこの環境で使えなかったため Claude が代行した（定例会の月を探す3本のスクリプトに別々にあった FILE と --キー値の読み取り opt を scripts/intake/sessions-common.js にまとめた）。#1410 は担当の Copilot をこの環境で使えなかったため Claude が代行した（定例会の月を探す2本のスクリプトに別々にあった half・漢数字の表を scripts/intake/sessions-common.js にまとめた）。#1405 は担当の Gemini をこの環境で使えなかったため Claude が代行した（定例会の月を探す2本のスクリプトにあった today・SITES・hostOf を scripts/intake/sessions-common.js にまとめた）。#1400 は Claude がリファクタした（test・scripts/tools に3か所あった再帰のファイル集め walk を scripts/lib/walk.js にまとめた）。#1380 は担当の Muse をこの環境で使えなかったため Claude が代行した（7つのスクリプトにあった sleep の同じ定義を scripts/lib/sleep.js に1つにまとめた）。#1375 は担当の OpenCode をこの環境で使えなかったため Claude が代行した（手紙の文面データを letter-data.js に分けた）。#1365 は担当の Gemini が利用上限で使えなかったため Claude が代行した（#1360 で作った scripts/intake/jsonl.js に、intake-fill・intake-nonresident・intake-reach・intake-top・phone に別々にあった JSONL の読み書きを集約し、writeJsonl を足した）。#1360 は Claude がリファクタした（kaito-build.js と kaito-result.js に別々にあった readJsonl を scripts/intake/jsonl.js に1つにまとめた）。#1355 は Muse がリファクタした（巨大な生成・状態データを .claudeignore / .cursorignore に追加）。#1350 は担当の Gemini が利用上限に達していたため Claude が代行した。行ったら、ここの「次回」を次の5の倍数と次の担当に書き換える。

## データファイルを変更するとき

- `site/data/*.js` のうち自動生成ファイルは、原則として手で編集せず、対応する `scripts/` の生成処理を使います。
- `site/themes/*/asks-*.js` は実際の文面データです。`id` を変えず、各項目の形式、末尾のカンマ、文字列の引用符を保ちます。根拠や数字を追加・変更するときは、一次資料を確認できたものを基本とし、信頼のおける二次資料（国会の調査室・国会図書館の解説、公的機関の委託調査、査読のある系統的レビュー、国際機関・専門機関の報告など）は原文を開いて確かめたうえで、refs に `secondary: true` を付けて加えます。出どころのはっきりしない記事やまとめサイトは使いません。報道機関・個人のサイトを参照したとき（docs を含む）は、消えたときの証拠として `node scripts/tools/archive.js <URL> "<題名>"` で保存します（本文は Git に入れない sources/archive/、記録は site/data/state/archive-index.json）。
- データを変更したら `npm test` を実行し、必要に応じて対象画面を最後まで操作して生成結果を確認します。データの全量をコンテキストに載せるのではなく、対象のキーや先頭コメントなど必要な範囲だけを読みます。
- 本番で読み込むデータファイルは、トークン節約のためだけに分割・圧縮・形式変更しません。

## プロンプトの書き方

- 対象ファイルを明示します。例：「`site/js/wizard.js` と `templates/make.html` の進捗表示だけを変更する」。
- 作業範囲を1つに絞り、変更しない範囲も書きます。例：「データファイルと他テーマは変更しない」。
- データが必要な場合は、対象ファイル、必要なキー・範囲、確認したい目的を指定します。

## 確認

- JavaScript の変更は `npm test` と `npm run lint` を基本にします。
- 変更が UI の場合は、対象画面の操作確認も行います。
