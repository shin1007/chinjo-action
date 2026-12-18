#!/usr/bin/env python3
# テーマ文面（site/themes/）が引用する国法令・条例を、公開データで照合する。
#
#   python scripts/tools/citation-check.py            … 抽出して条ごとに照合する
#   python scripts/tools/citation-check.py --no-verify … 抽出だけ（ネットに出ない）
#   python scripts/tools/citation-check.py --refresh   … 法令一覧とAPIキャッシュを取り直す
#   python scripts/tools/citation-check.py --strict    … 未知の「要確認」があれば終了コード1
#
# 国法令: 条文くん公開法令データ（https://joubun-kun.com/law/data 、CC BY 4.0）。
#   法令一覧 laws.jsonl.gz を Hugging Face から落とし、条の照合は1条API
#   https://joubun-kun.com/law/<law_id>/<条>.json を使う（結果はキャッシュ）。
#   出典: e-Gov法令検索（デジタル庁）。条文くん（司法書士法人そうぞう）が加工。
# 条例: 同志社大学「条例Webアーカイブデータベース」（https://jorei.slis.doshisha.ac.jp/ ）。
#   API・一括取得はなく、利用規約（研究・教育目的）で自動取得の可否が明示されていないため、
#   このツールは検索URLを出すだけ。確認は人がブラウザで行い、現行性は自治体公式例規集で裏を取る。
#   先例条例を探す（提案する条例を既に制定した自治体数・条文比較）用途が本命。
#
# 法令名に付いていない「第○条」も、直前の法令名・e-GovのURL・条約名・条例名・
# 外国法の手がかりから辿って分類する（国法令と判定できたものは照合対象に加える。
# 条例・条約・外国法・改正法の附則は照合対象にしない）。
#
# 出力（scripts/.citation-cache/ 、Gitには入れない）:
#   citations.tsv       照合対象の引用（出現ごと。origin=直接/文脈、confidence=高/中）
#   bare_articles.tsv   法令名に付かない「第○条」の分類と手がかり
#   verify_results.tsv  ユニーク引用ごとの照合結果（見出し・e-Gov原文URL・判例件数）
#   mentions.tsv        法令名のみの言及
#   ordinances.tsv      「〜条例」の言及と条例DB検索URL
#   unmatched.tsv       辞書にない「〜法」候補（通称・条約・外国法など）
#
# 2026-12-18の結果: 照合対象410か所（直接220・文脈190、ユニーク154件）中152件一致。
# 要確認2件は下の KNOWN_EXCEPTIONS（未施行改正とドイツ法引用）。
# 法令名に付かない「第○条」299か所の内訳は国法令190・条例52・条約等39・附則12・外国法6。
import argparse
import collections
import csv
import gzip
import json
import os
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
THEMES = os.path.join(ROOT, 'site', 'themes')
CACHE = os.path.join(ROOT, 'scripts', '.citation-cache')
LAWS_URL = 'https://huggingface.co/datasets/souzou-office/joubun-kun-law-data/resolve/main/data/laws.jsonl.gz'
UA = {'User-Agent': 'Mozilla/5.0 (citation-check; chinjo-action)', 'Accept': 'application/json'}

# データに略称がない通称などの補充（通称 -> 正式な法令名）
ALIASES = {
    '憲法': '日本国憲法',
    '重要土地等調査法': '重要施設周辺及び国境離島等における土地等の利用状況の調査及び利用の規制等に関する法律',
}
# 照合で引っかかるが文面の誤りではないもの（law_id, 条, 枝番）-> 理由
KNOWN_EXCEPTIONS = {
    ('326CO0000000319', '62', '2'): '入管法第62条の2は2024年改正の新設条文で2027-04-01施行予定。現行データにまだ無い',
    ('423AC0000000051', '158', ''): 'ドイツの家事事件・非訟事件手続法第158条の引用。日本の同名法には無い',
}


def norm(s):
    return unicodedata.normalize('NFKC', s or '')


def load_laws(refresh):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, 'laws.jsonl.gz')
    if refresh or not os.path.exists(path):
        req = urllib.request.Request(LAWS_URL, headers=UA)
        with urllib.request.urlopen(req, timeout=120) as r, open(path, 'wb') as f:
            f.write(r.read())
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        return [json.loads(line) for line in f]


def build_dict(laws):
    name_to_law = {}
    for law in laws:
        names = [law['law_title']]
        if law.get('abbrev'):
            names += re.split(r'[,、]', law['abbrev'])
        for n in names:
            n = norm(n).strip()
            if len(n) >= 2:
                cur = name_to_law.get(n)
                if cur is None or (cur['law_type'] != 'Act' and law['law_type'] == 'Act'):
                    name_to_law[n] = law
    by_title = {law['law_title']: law for law in laws}
    for alias, title in ALIASES.items():
        if title in by_title:
            name_to_law[alias] = by_title[title]
    return name_to_law


class AC:
    """Aho-Corasick 法令名の最長一致抽出用。"""

    def __init__(self, patterns):
        self.next = [{}]
        self.fail = [0]
        self.out = [[]]
        for p in patterns:
            node = 0
            for ch in p:
                nxt = self.next[node].get(ch)
                if nxt is None:
                    nxt = len(self.next)
                    self.next[node][ch] = nxt
                    self.next.append({})
                    self.fail.append(0)
                    self.out.append([])
                node = nxt
            self.out[node].append(p)
        q = collections.deque()
        for node in self.next[0].values():
            self.fail[node] = 0
            q.append(node)
        while q:
            r = q.popleft()
            for ch, node in self.next[r].items():
                q.append(node)
                f = self.fail[r]
                while f and ch not in self.next[f]:
                    f = self.fail[f]
                self.fail[node] = self.next[f].get(ch, 0)
                self.out[node] += self.out[self.fail[node]]

    def find(self, text):
        node = 0
        for i, ch in enumerate(text):
            while node and ch not in self.next[node]:
                node = self.fail[node]
            node = self.next[node].get(ch, 0)
            for p in self.out[node]:
                yield i - len(p) + 1, i + 1, p


KANJI_NUM = {'一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
             '十': 10, '百': 100, '千': 1000}


def kanji_to_int(s):
    if s.isdigit():
        return int(s)
    total = cur = 0
    for ch in s:
        v = KANJI_NUM.get(ch)
        if v is None:
            return None
        if v >= 10:
            total += (cur or 1) * v
            cur = 0
        else:
            cur = v
    return total + cur


ART_RE = re.compile(r'第(?P<num>[0-9]+|[一二三四五六七八九十百千]+)(?P<letter>[a-z])?条'
                    r'(?:の(?P<branch>[0-9]+|[一二三四五六七八九十]+))?'
                    r'(?:第(?P<para>[0-9]+|[一二三四五六七八九十]+)項)?')
ORD_RE = re.compile(r'([一-龥ぁ-んァ-ヶー・]{2,45}条例)')
LAWLIKE_RE = re.compile(r'([一-龥ァ-ヶー・]{2,30}(?:法|憲法|条約|規約|宣言|政令|省令))')
TREATY_RE = re.compile(r'([一-龥ぁ-んァ-ヶー・]{2,40}(?:条約|規約|宣言))')
FOREIGN_RE = re.compile(r'((?:ドイツ|フランス|イングランド|ウェールズ|米国|アメリカ|韓国|台湾|スウェーデン|欧州)'
                        r'[^。\'"]{0,40}?(?:法|条約))')
EGOV_RE = re.compile(r'laws\.e-gov\.go\.jp/law/([0-9A-Z]+)')
# 項目や欄が切り替わった印。これを跨いだ法令名は条番号の手がかりにしない
BOUNDARY_RE = re.compile(r'\},\s*\{|\n\s*(?:title|reason|text|label|forStaff|yoboText|source):')


def extract(name_to_law, laws):
    law_by_id = {law['law_id']: law for law in laws}
    law_by_title = {law['law_title']: law for law in laws}
    ac = AC(name_to_law.keys())
    files = []
    for theme in sorted(os.listdir(THEMES)):
        d = os.path.join(THEMES, theme)
        if os.path.isdir(d):
            files += [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith('.js')]
    citations, mentions, ordinances, bare_rows = [], [], [], []
    unmatched = collections.Counter()
    matched_names = set(name_to_law)
    for path in files:
        text = norm(open(path, encoding='utf-8').read())
        rel = os.path.relpath(path, THEMES)
        theme = rel.split(os.sep)[0]
        hits = sorted(ac.find(text), key=lambda h: (h[0], -(h[1] - h[0])))
        chosen, last_end = [], -1
        for s, e, name in hits:
            if s >= last_end:
                chosen.append((s, e, name))
                last_end = e
        covered = []
        for s, e, name in chosen:
            law = name_to_law[name]
            window = text[e:e + 16]
            art = ART_RE.search(window) if re.match(r'[\s（(「『]*第[0-9一二三四五六七八九十百千]+条', window) else None
            ctx = text[max(0, s - 30):e + 40].replace('\n', ' ')
            if art and not art.group('letter'):
                citations.append(dict(
                    theme=theme, file=rel, cited_name=name, law_title=law['law_title'],
                    law_id=law['law_id'], law_type=law['law_type'],
                    article=kanji_to_int(art.group('num')),
                    branch=kanji_to_int(art.group('branch')) if art.group('branch') else '',
                    paragraph=kanji_to_int(art.group('para')) if art.group('para') else '',
                    origin='直接', confidence='高', anchor=name, context=ctx))
                covered.append((e + art.start(), e + art.end()))
            else:
                mentions.append(dict(theme=theme, file=rel, cited_name=name,
                                     law_title=law['law_title'], law_id=law['law_id'], context=ctx))
        # 法令名に付いていない「第○条」を、直前の手がかり（法令名・e-GovのURL・
        # 条約名・条例名のうち一番近いもの）から辿る
        anchors = [dict(end=e, kind='law', label=name, law=name_to_law[name]) for s, e, name in chosen]
        anchors += [dict(end=m.end(), kind='ordinance', label=m.group(1), law=None)
                    for m in ORD_RE.finditer(text)]
        anchors += [dict(end=m.end(), kind='treaty', label=m.group(1), law=None)
                    for m in TREATY_RE.finditer(text)]
        anchors += [dict(end=m.end(), kind='foreign', label=m.group(1), law=None)
                    for m in FOREIGN_RE.finditer(text)]
        anchors += [dict(end=m.end(), kind='egov', label=m.group(0), law=law_by_id[m.group(1)])
                    for m in EGOV_RE.finditer(text) if m.group(1) in law_by_id]
        prio = {'egov': 4, 'law': 3, 'foreign': 2, 'treaty': 1, 'ordinance': 0}
        for m in ART_RE.finditer(text):
            if any(s <= m.start() < e for s, e in covered):
                continue
            ctx = text[max(0, m.start() - 60):m.end() + 30].replace('\n', ' ')
            row = dict(theme=theme, file=rel, article_text=m.group(0), classification='未解決',
                       confidence='', anchor='', distance='', law_title='', context=ctx)
            if m.group('letter'):
                # 第158c条のような形は日本の法令にはない（外国法の引用）
                row['classification'] = '外国法（推定）'
                bare_rows.append(row)
                continue
            if text[max(0, m.start() - 6):m.start()].rstrip().endswith('附則'):
                # 改正法の附則の条は本則の条と別物なので照合対象にしない
                row['classification'] = '附則'
                bare_rows.append(row)
                continue
            cands = [a for a in anchors if 0 <= m.start() - a['end'] <= 600]
            if cands:
                a = max(cands, key=lambda a: (a['end'], prio[a['kind']]))
                dist = m.start() - a['end']
                between = text[a['end']:m.start()]
                row.update(anchor=a['label'], distance=dist)
                if a['kind'] in ('law', 'egov'):
                    law = a['law']
                    # 「同法施行令第○条」「令第○条」は施行令、「法第○条」（施行令・規則の
                    # 資料の中で）は親の法律を指す
                    before = text[max(0, m.start() - 12):m.start()]
                    derived = None
                    dm = re.search(r'同法?(施行令|施行規則)$', before)
                    if dm:
                        derived = law['law_title'] + dm.group(1)
                    elif re.search(r'(?<![一-龥])令$', before) and not law['law_title'].endswith('施行令'):
                        derived = law['law_title'] + '施行令'
                    elif re.search(r'(?<![一-龥])規則$', before) and not law['law_title'].endswith('施行規則'):
                        derived = law['law_title'] + '施行規則'
                    elif re.search(r'(?<![一-龥])法$', before) and law['law_title'].endswith(('施行令', '施行規則')):
                        derived = re.sub(r'施行(令|規則)$', '', law['law_title'])
                    if derived and derived in law_by_title:
                        law = law_by_title[derived]
                        row['anchor'] = f"{a['label']}→{derived}"
                    same_law_word = between.rstrip().endswith(('同法', '同条', '当該法律', '法律の本文'))
                    if a['kind'] == 'egov' or dist <= 60 or same_law_word:
                        conf = '高'
                    elif dist <= 400 and not BOUNDARY_RE.search(between):
                        conf = '中'
                    else:
                        conf = '低'
                    row.update(classification='国法令', confidence=conf, law_title=law['law_title'])
                    if conf in ('高', '中'):
                        citations.append(dict(
                            theme=theme, file=rel, cited_name=a['label'], law_title=law['law_title'],
                            law_id=law['law_id'], law_type=law['law_type'],
                            article=kanji_to_int(m.group('num')),
                            branch=kanji_to_int(m.group('branch')) if m.group('branch') else '',
                            paragraph=kanji_to_int(m.group('para')) if m.group('para') else '',
                            origin='文脈', confidence=conf, anchor=a['label'], context=ctx))
                elif a['kind'] == 'ordinance':
                    row['classification'] = '条例'
                elif a['kind'] == 'foreign':
                    row['classification'] = '外国法（推定）'
                else:
                    row['classification'] = '条約等'
            bare_rows.append(row)
        for m in ORD_RE.finditer(text):
            q = urllib.parse.urlencode({'rows': 50, 'start': 0, 'title': m.group(1), 'collection': 'latest'})
            ordinances.append(dict(theme=theme, file=rel, name=m.group(1),
                                   jorei_search_url=f'https://jorei.slis.doshisha.ac.jp/search?{q}',
                                   context=text[max(0, m.start() - 20):m.end() + 30].replace('\n', ' ')))
        for m in LAWLIKE_RE.finditer(text):
            cand = m.group(1)
            if cand in matched_names:
                continue
            if any(cand.endswith(n) for n in matched_names if 2 <= len(n) < len(cand)):
                continue
            unmatched[cand] += 1
    return files, citations, mentions, ordinances, bare_rows, unmatched


def fetch_article(cache, law_id, article, branch):
    key = f'{law_id}/{article}' + (f'-{branch}' if branch else '')
    if key in cache:
        return cache[key]
    req = urllib.request.Request(f'https://joubun-kun.com/law/{key}.json', headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.load(r)
        out = dict(status=r.status, caption=d.get('caption'), deleted=d.get('deleted'),
                   unenforced=d.get('unenforced'),
                   paragraphs=[p.get('num') for p in d.get('paragraphs', [])],
                   page_url=d.get('page_url'), source_url=d.get('source_url'),
                   hanrei_total=(d.get('hanrei') or {}).get('total'),
                   tsutatsu=len(d.get('tsutatsu') or []),
                   delegations=len(d.get('delegations') or []),
                   full_text_head=(d.get('full_text') or '')[:120].replace('\n', ' '))
    except urllib.error.HTTPError as e:
        out = dict(status=e.code)
    except Exception as e:  # noqa: BLE001 - 結果に残して続行する
        out = dict(status='error', error=str(e))
    cache[key] = out
    time.sleep(0.3)
    return out


def verify(citations, refresh):
    cache_path = os.path.join(CACHE, 'api_cache.json')
    cache = {}
    if not refresh and os.path.exists(cache_path):
        cache = json.load(open(cache_path, encoding='utf-8'))
    uniq = {}
    for r in citations:
        uniq[(r['law_id'], str(r['article']), str(r['branch']))] = r
    results = []
    for (law_id, article, branch), r in sorted(uniq.items()):
        v = fetch_article(cache, law_id, article, branch)
        cited_paras = sorted({str(x['paragraph']) for x in citations
                              if (x['law_id'], str(x['article']), str(x['branch'])) == (law_id, article, branch)
                              and x['paragraph']})
        paras = set(v.get('paragraphs') or [])
        para_ok = ''
        if cited_paras and paras:
            para_ok = 'ok' if all(p in paras for p in cited_paras) else '項が見つからない'
        # deletedフラグが立っていても見出しと本文がある条は実在する
        # （例: 住民基本台帳法施行令第30条の17。見出しの「削除」に引っ張られた誤判定の疑い）
        really_deleted = v.get('deleted') and not v.get('caption') \
            and (v.get('full_text_head') or '').strip() in ('', '削除')
        if v.get('status') == 200 and not really_deleted and para_ok != '項が見つからない':
            verdict = 'OK'
            note = 'deletedフラグが立つが見出しと本文あり（データ側の誤判定の疑い）' if v.get('deleted') else ''
        elif (law_id, article, branch) in KNOWN_EXCEPTIONS:
            verdict, note = '要確認（既知）', KNOWN_EXCEPTIONS[(law_id, article, branch)]
        else:
            verdict, note = '要確認', f"status={v.get('status')} deleted={v.get('deleted')} {para_ok}"
        results.append(dict(
            verdict=verdict, note=note, cited_name=r['cited_name'], law_title=r['law_title'],
            article=article, branch=branch, cited_paragraphs=','.join(cited_paras),
            paragraph_check=para_ok, caption=v.get('caption') or '',
            unenforced=v.get('unenforced') if v.get('status') == 200 else '',
            hanrei_total=v.get('hanrei_total') if v.get('status') == 200 else '',
            tsutatsu=v.get('tsutatsu') if v.get('status') == 200 else '',
            delegations=v.get('delegations') if v.get('status') == 200 else '',
            page_url=v.get('page_url') or '', source_url=v.get('source_url') or '',
            occurrences=sum(1 for x in citations
                            if (x['law_id'], str(x['article']), str(x['branch'])) == (law_id, article, branch)),
            full_text_head=v.get('full_text_head') or ''))
    json.dump(cache, open(cache_path, 'w', encoding='utf-8'), ensure_ascii=False)
    return results


def dump(rows, fname, fields):
    with open(os.path.join(CACHE, fname), 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=fields, delimiter='\t', extrasaction='ignore')
        w.writeheader()
        w.writerows(rows)


def main():
    ap = argparse.ArgumentParser(description='テーマ文面の法令・条例引用を照合する')
    ap.add_argument('--no-verify', action='store_true', help='抽出だけ行う')
    ap.add_argument('--refresh', action='store_true', help='法令一覧とAPIキャッシュを取り直す')
    ap.add_argument('--strict', action='store_true', help='未知の「要確認」があれば終了コード1')
    args = ap.parse_args()

    laws = load_laws(args.refresh)
    name_to_law = build_dict(laws)
    files, citations, mentions, ordinances, bare_rows, unmatched = extract(name_to_law, laws)
    dump(citations, 'citations.tsv',
         ['theme', 'file', 'cited_name', 'law_title', 'law_id', 'law_type', 'article', 'branch',
          'paragraph', 'origin', 'confidence', 'anchor', 'context'])
    dump(bare_rows, 'bare_articles.tsv',
         ['theme', 'file', 'article_text', 'classification', 'confidence', 'anchor', 'distance',
          'law_title', 'context'])
    dump(mentions, 'mentions.tsv', ['theme', 'file', 'cited_name', 'law_title', 'law_id', 'context'])
    dump(ordinances, 'ordinances.tsv', ['theme', 'file', 'name', 'jorei_search_url', 'context'])
    dump([dict(candidate=k, count=v) for k, v in unmatched.most_common()],
         'unmatched.tsv', ['candidate', 'count'])

    uniq = {(c['law_id'], c['article'], c['branch']) for c in citations}
    direct = sum(1 for c in citations if c['origin'] == '直接')
    bare_counts = collections.Counter(
        (r['classification'] + (f"（{r['confidence']}）" if r['confidence'] else '')) for r in bare_rows)
    print(f'対象 {len(files)}ファイル / 法令辞書 {len(name_to_law)}名（{len(laws)}法令）')
    print(f'照合対象の引用 {len(citations)}か所（直接{direct}・文脈{len(citations) - direct}、'
          f'ユニーク{len(uniq)}件） / 法令名のみ {len(mentions)}か所')
    print(f'法令名に付かない「第○条」 {len(bare_rows)}か所の内訳 {dict(bare_counts)}'
          f'（詳細は bare_articles.tsv）')
    print(f'「〜条例」の言及 {len(ordinances)}か所（検索URLは ordinances.tsv）')
    print(f'出力先 {CACHE}')

    if args.no_verify:
        return 0
    results = verify(citations, args.refresh)
    dump(results, 'verify_results.tsv', list(results[0].keys()))
    counts = collections.Counter(r['verdict'] for r in results)
    print('照合結果', dict(counts))
    for r in results:
        if r['verdict'] != 'OK':
            print(f"  {r['verdict']}: {r['cited_name']}第{r['article']}条"
                  f"{'の' + r['branch'] if r['branch'] else ''}（{r['occurrences']}か所） {r['note']}")
    if args.strict and counts.get('要確認'):
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
