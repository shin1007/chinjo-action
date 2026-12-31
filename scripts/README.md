# scripts/ の置き場所

系統ごとにフォルダを分けている。呼ぶときは `node scripts/<系統>/<名前>.js`（`package.json` の `npm run` からも呼べる）。

| フォルダ | 何をするものか | 例 |
|---|---|---|
| `intake/` | 議会・自治体の受け付け方と、寄せられた意見と回答の DB（`site/data/intake/`・`site/data/kaito/`）を調べて作る・点検する。パブリックコメントの監視、要望ページ探しもここ。ほかの AI への依頼文（`*-prompt-grok.md`）もここ | `intake.js`・`intake-verify.js`・`kaito-build.js`・`pubcom-watch.js`・`progress.js`・`refresh.js` |
| `data/` | `site/data/` の自動生成ファイルを作る（駅・郵便番号・国会議員・都道府県ごとの分割など）、検索・AI 向けの書き出し | `access.js`・`zip.js`・`diet-members.js`・`split-pref-data.js`・`export-ai.js` |
| `roster/` | 議員名簿のページ探しと、名前の取り出し（`site/data/roster/`）。候補者の名簿、苗字の一覧（`surnames.txt`） | `roster-find.js`・`roster-names.js`・`roster-unofficial.js`（公式の名簿が見つからない議会の、公式ではない名簿を探す。`site/data/roster-unofficial.json`） |
| `unei/` | 運営者の定期の提出（議会・自治体）のメニュー、フォームの入力、リマインダー | `unei.js`・`unei-menu.ps1`・`unei-reminder.ps1` |
| `sns/` | X への自動投稿、紹介画像・動画づくり、Vercel Analytics の週報、応援の月次集計 | `post-x.js`・`sns-evergreen.js`・`make-promo-*.py`・`support-month.js` |
| `tools/` | サイトと文書の生成・点検（ページの組み立て、やさしい説明、資料の索引、サイトマップ、リンク確認、速さの測定、docs の一覧、法令・条例引用の照合） | `pages.js`・`easy.js`・`refs.js`・`sitemap.js`・`check-links.js`・`speed.js`・`docs-index.js`・`citation-check.py` |

- 設定・キャッシュ（`.intake-cache/`・`.geocode-cache.json` など、Git に入れないもの）は `scripts/` 直下に置く。サブフォルダの中には作らない。
- スクリプトからリポジトリのルートを指すときは `path.join(__dirname, '..', '..')`（Python は `parent.parent.parent`）。サブフォルダの1段ぶん深い。
- 新しいスクリプトは、上の表で一番近いフォルダに置く。どれにも合わなければ `tools/`。
