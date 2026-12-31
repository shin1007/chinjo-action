# 陳情・要望の受け付け方のデータベース

| ファイル | 中身 |
|---|---|
| `chinjo.jsonl` | 議会への陳情（請願は対象外）。1行1議会 |
| `yobo.jsonl` | 首長（知事・市区町村長）への要望・市民の声。1行1自治体 |

どちらも 47都道府県＋全市区町村の 1787 行。ここが本体で、手で（またはAIで）1行ずつ書き足していく。
`node scripts/intake/intake.js check` で形を確かめる（`npm test` でも走る）。`stats` で埋まり具合を数える。
`export` で作成画面用の site/data/intake.js を書き出す（公式サイト・事務局の回答を根拠にした値だけ。npm test で書き出し忘れを見つける）。
`coverage` で /coverage（人口カバー率と、まだわからない自治体の一覧）用の site/data/coverage.json を書き出す（npm test で書き出し忘れを見つける）。
`population` で人口を `municipality-populations.json` から入れ直す。
`migrate` は最初に今あるデータ（mail.js・mail-policy.js・councils.js・request-pages.js・docs/自治体と議会/調査/郵送の扱いが不明な議会.csv）から作ったときのもので、`--force` を付けると手で足した分が消える。

## 1行の形

```json
{
  "id": "北海道/札幌市",          // 都道府県/市区町村（都道府県は "@"）
  "pref": "北海道", "name": "札幌市", "level": "municipality",   // level: pref | municipality
  "population": 1954588, "population_as_of": "2026-01-01",       // 総務省 住民基本台帳人口。不明は null
  "to": "札幌市議会",             // 宛先
  "methods": {                    // 出し方ごとに、住民／住民以外の扱い
    "hand":  {"resident": "review", "nonresident": "unknown"},   // 持参
    "mail":  {...},               // 郵送
    "email": {...},               // メール
    "form":  {...},               // Webフォーム・電子申請
    "fax":   {...}                // FAX
  },
  "top_url": "...",               // 議会（chinjo）・自治体（yobo）のトップページ。scripts/intake/intake-top.js で、開いて題名を確かめたものだけ入れる（題名を sources の quote に残す）
  "top_url_note": "専用ページ未確認",   // 議会の専用ページが見つからず top_url を入れられないとき（運営者が探して見つからなかったもの。2026-12-09）。専用ページが見つかったら top_url を入れてこの欄を消す
  "page_url": "...",              // 出し方の案内ページ（要望は page_title も）
  "pubcom_url": "...", "pubcom_title": "...",                    // パブリックコメント（意見募集）の案内・一覧のページ ※要望のみ。2026-11-20 に都道府県と政令市の67件、同日に人口の多い市区町村30件（--next 30）を scripts/intake/intake-pubcom.js で探し、ページの題名を見て確かめた
  "forms": [                      // Webフォーム（複数あれば全部。scripts/intake/intake-forms.js で振り分ける。2026-12-03 に form_url から移した）
    {"url": "...", "kind": "submit", "label": "請願・陳情オンライン提出フォーム"},  // submit：陳情・要望そのものを出せる。作成画面と提出（unei.js）は先頭の submit を使う
    {"url": "...", "kind": "inquiry", "label": "議会事務局へのお問い合わせ"}        // inquiry：事務局・担当課への質問用（運営側だけで使う）
  ],                              // 並びは専用のフォーム → 汎用の電子申請 → 質問用。電子申請の総合ページ・申請書ダウンロード・手続きの検索などのサイト共通の入口は入れない
  "email_addr": "...",            // あれば
  "deadline": "...",              // 締切（案内の一文）
  "sessions": "3・6・9・12",       // 定例会の月（・区切り）。根拠の一文から scripts/intake/intake-sessions.js で読み取る（#722）。作成画面で「次は○月の定例会」と出す
  "copies": "...", "format": "...",                              // 部数、様式についての案内の一文（「様式は自由」など）
  "ref_copies": 30,                // 参考資料を添えるとき、公式案内が求めている部数（整数。copies の文に条件も書く）。作成画面で提出前に知らせ、印刷の部数に足す
  "ref_limit": "A4で10枚まで",    // 参考資料の枚数・大きさなどの決まり（文）
  "conditions": ["陳情者が委員会で説明しないと審査しない"],  // 事務局が課す特別な条件（文の配列）。電話で聞いた分は scripts/intake/phone.js で入る
  "format_url": "...", "format_title": "...",                 // 議会が出している陳情書の様式・記入例のファイル（なければ請願と共通のもの）と、そのリンクの名前
  "anonymous_ok": "no",           // 匿名で出せるか（yes/no/unknown）
  "name_published": "yes",        // 氏名が会議録・文書表などで公開されるか
  "statement": "yes",             // 陳情者が意見陳述（趣旨説明）できるか ※陳情のみ
  "result_notice": "yes",         // 結果を知らせてくれるか ※陳情のみ
  "reply": "yes",                 // 回答をくれるか ※要望のみ
  "resubmit": "...",              // 同じ趣旨の出し直しの決まり
  "nonresident_rule": {           // 住民以外（自治体の外の人）の陳情の扱いの決まり ※陳情のみ。node scripts/intake/intake-nonresident.js で入れる
    "who": "市外に住所がある人",    // 誰が対象か（「県外」「在住・在勤・在学していない人」など議会ごとに違う）
    "methods": ["mail"],          // どの出し方に当てはまるか（"all" は出し方に関わらず）
    "effect": "distribute",       // distribute 審査せず配付・回覧だけ／may_distribute 議長などの判断で審査しないことがある／as_request 要望書として扱う／no 出せない／same 住民と同じ扱い
    "unless": "..."               // 例外（在勤・在学、市政に利害関係がある、など）
  },
  "anyone_can_submit": "yes",     // 案内に「どなたでも提出できます」とある（住民以外の陳情も審査するとは限らない）
  "unresolved": "...",            // 調べたが判定できなかった理由
  "note": "...",
  "sources": [                    // 根拠。値を unknown 以外にしたら必ず1つ以上
    {"fields": ["methods.mail"], "quote": "案内ページの一文", "url": "...",
     "checked_at": "2026-11-05",
     "route": "official_site",    // official_site 公式サイト／office_reply 事務局への問い合わせの回答／user_tip 利用者からの情報（未確認）／auto_extract 機械で読み取っただけ
     "confidence": "confirmed",   // confirmed はっきり書いてある／likely 文面から推し量った／unknown
     "from": "mail.js:ok"}        // どのデータから来たか（任意）
  ]
}
```

### methods の値
- 陳情：`review` 審査する／`distribute` 配付・閲覧だけ／`chair_decides` 審査するかどうかを議長が決める（画面では「議長が決める」。**住民以外の欄だけ**。原文に「議長が認めた（判断する）ものは審議に付さない」「議長が必要と認めれば審査する」などとあるとき。議会運営委員会・委員会・各議員が決める議会、「配付する場合としない場合がある」と決める人が書いていない議会は入れない。入れる道具は scripts/intake/intake-chair.js。住民の欄で受け付け後に案件ごとに決める議会は handling）／`accept` 受け付けるが扱いは書いていない／`no` 受け付けない（受け取っても陳情として扱わず、議員への配付もしないものを含む）／`unknown`
- 要望：`accept` 受け付ける／`no` 受け付けない／`unknown`

例：「持参のみ」は hand=review・mail=no、「住民以外の郵送は配付だけ」は mail={review, distribute}。

## 移したときの読み替え（2026-11-12）
- mail.js `ok` → mail 住民 accept・住民以外 unknown（案内は「郵送でも受け付ける」とだけで、審査か配付かは書いていない。2026-12-01 に「両方 review」から直した）。`outside` → mail 住民 review・住民以外 distribute。`jisan` → mail 両方 distribute・hand 住民 review。`none` → mail・hand とも distribute。
- councils.js の `denshi` → form 住民 accept（route は auto_extract。公式サイトで確かめ直す）。`deadline`・`yusoNote`・`outsideNote` は sources に auto_extract として残した。
- request-pages.js → 要望の page_url・page_title（auto_extract）。出し方はまだ全部 unknown。

## まだ反映していないもの
- サイト（wizard.js など）はまだ mail.js・councils.js を読んでいる。こちらへ切り替えるのは別の作業。
- Supabase の `council_tips` に届いた情報は、取り込むときに route を `user_tip` にする。

## 案内ページから埋める（2026-11-12〜）
1. `node scripts/intake/intake-fetch.js chinjo|yobo`：案内ページの本文を `scripts/.intake-cache/` に取る（公開しない）。取れなかったものは [docs/自治体と議会/調査/受け付け方の案内ページを取得できなかった自治体.md](../../../docs/自治体と議会/調査/受け付け方の案内ページを取得できなかった自治体.md) に書く。
2. `node scripts/intake/intake-extract.js chinjo|yobo [--list|--apply]`：本文を決まった言い回しで読み取り、`unknown` の項目だけ埋める。根拠の一文を sources に `route: official_site, confidence: likely, from: intake-extract` で残す。読み取りが食い違ったものは note に書いて値は入れない。
3. `node scripts/intake/intake.js report`：一覧表 [docs/自治体と議会/調査/陳情・要望の受け付け方の一覧.md](../../../docs/自治体と議会/調査/陳情・要望の受け付け方の一覧.md) を作り直す。

機械の読み取りには間違いが混じる（例：住民の扱いだけ書いてあって住民以外は「?」のまま、内容の制限を受付の制限と取り違える）。原文を読んで確かめたら、その sources の confidence を confirmed にする。
要望の「受け付けません」は営業・誹謗中傷など内容の制限がほとんどなので、読み取りでは「不可」にしない（「市民に限る」などの書き方だけ住民以外を「不可」にする）。

## 住民以外の扱い（2026-11-17〜）
- 根拠の一文と判断は scripts/intake/intake-nonresident.jsonl に1行1議会で書き、`node scripts/intake/intake-nonresident.js scripts/intake/intake-nonresident.jsonl` で chinjo.jsonl に入れる（何度流しても同じ結果になる）。
- `--anyone` を付けると、案内ページの本文（.intake-cache）に「どなたでも」「誰でも」とある議会に anyone_can_submit を付ける（confidence は likely）。
- 案内ページに書いてなく、取扱基準・要綱のPDFに書いてある議会が多い。PDFは日本語を pdftotext で取れないので、PyMuPDF（python -E -P で使う。-I だと読み込めない）で読む。

## 出典の照合（2026-11-20〜）

`node scripts/intake/intake-verify.js` で、`sources` の `quote` が `url` のページにいまも載っているかを機械で確かめる（空白・句読点・全角半角の違いは無視する。「…」で省いた引用は、かたまりごとに確かめる）。毎月（.github/workflows/intake-verify.yml）と、議員の改選のあと（同じワークフローを手で走らせる）に行う。
結果は `verify.json`（URL ごと）と `../verify-summary.json`（/coverage に出す件数）。確かめられなかったものは docs/陳情の文面/根拠/出典を確かめられなかったもの.md に、直リンクと一文を検索するリンクつきで並べる。手で保存したページは `--file <URL> <ファイル>` で登録する。PDF の出典はまだ照合できない。
