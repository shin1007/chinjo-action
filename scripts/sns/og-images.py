# リンクカード（og:image、1200×630）を作る。サイトのトップとテーマのページの見出しに合わせている。
#   python scripts/sns/og-images.py          全部作り直す
#   python scripts/sns/og-images.py top      トップのカード（site/og-image.png）だけ作り直す
# Windows の游ゴシック（YuGothB.ttc・YuGothM.ttc）を使う。なければ Noto Sans CJK JP（Linux）で代わりにする。見出しを変えたら、ここも直して作り直す。
import os
import sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'site')
FONTS = 'C:/Windows/Fonts'
W, H = 1200, 630
MAIN, MAIN_DARK, INK, MUTED = '#b85a2e', '#8f4423', '#20262b', '#65707a'
BG_FROM, BG_TO, SOFT, LINE = (244, 246, 247), (233, 237, 239), '#f7ede8', '#e4c4b5'

CARDS = [
    # (書き出す先, 上の小さな見出し, 大見出し（2行）, 下に並べる札)
    ('themes/kodomo/og-image.png', '子どもを守る陳情',
     ['子どもが両方の親と関わり続け', 'られる制度を、地方議会に。'],
     ['実子誘拐の解決', '共同親権の原則化']),
    ('themes/dansei/og-image.png', '男女平等を求める陳情',
     ['性別にかかわらず相談先と', '避難先がある制度を、地方議会に。'],
     ['男性も使える相談窓口', 'DV被害者の避難先']),
    ('themes/nihonjin/og-image.png', '日本人を守る陳情',
     ['税と社会保障のルールの', '見直しを、地方議会に。'],
     ['生活保護', '社会保険料の未納', '土地の取得規制']),
    ('themes/shiho/og-image.png', '司法に国民の声を届ける陳情',
     ['司法に国民の声が届く仕組みを、', '地方議会から国に。'],
     ['家庭裁判所の透明化', '国民審査の見直し']),
    ('themes/kenko/og-image.png', '国民の健康を守る陳情',
     ['病気を防ぎ、早く見つける', '施策を、地方議会に。'],
     ['健康のための課税', 'がん検診', '受動喫煙の防止']),
    ('themes/sonota/og-image.png', '税の公平と教育を守る陳情',
     ['税の公平と、公立の学校を', '守る施策を、地方議会に。'],
     ['法人への課税の見直し', '私立高校無償化']),
]


NOTO = {'YuGothB.ttc': 'NotoSansCJK-Bold.ttc', 'YuGothM.ttc': 'NotoSansCJK-Regular.ttc'}
NOTO_DIR = '/usr/share/fonts/opentype/noto'


def font(name, size):
    path = os.path.join(FONTS, name)
    if os.path.exists(path):
        return ImageFont.truetype(path, size)
    return ImageFont.truetype(os.path.join(NOTO_DIR, NOTO[name]), size, index=0)  # index 0 = JP


def draw_card(out, crumb, title, tags):
    img = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):  # サイトのヒーローと同じ、上から下への薄いグラデーション
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(BG_FROM, BG_TO)))
    d.rectangle([0, 0, 16, H], fill=MAIN)

    # 書類のアイコンとサイト名
    x0, y0 = 80, 70
    d.rounded_rectangle([x0, y0, x0 + 64, y0 + 64], radius=14, fill=MAIN)
    d.rectangle([x0 + 18, y0 + 13, x0 + 46, y0 + 51], fill='#fff')
    for i, w in enumerate([20, 20, 13]):
        d.rectangle([x0 + 23, y0 + 22 + i * 9, x0 + 23 + w, y0 + 25 + i * 9], fill=MAIN)
    d.text((x0 + 84, y0 + 4), '陳情アクション', font=font('YuGothB.ttc', 26), fill=MAIN_DARK)
    d.text((x0 + 84, y0 + 36), crumb, font=font('YuGothM.ttc', 22), fill=MUTED)

    # 大見出し（幅に収まるように字の大きさを決める）
    size = 64
    while max(d.textlength(s, font=font('YuGothB.ttc', size)) for s in title) > W - 160:
        size -= 2
    f = font('YuGothB.ttc', size)
    for i, s in enumerate(title):
        d.text((80, 215 + i * round(size * 1.45)), s, font=f, fill=INK)

    # 札
    ft, x = font('YuGothB.ttc', 26), 80
    for s in tags:
        w = d.textlength(s, font=ft) + 44
        d.rounded_rectangle([x, 470, x + w, 524], radius=27, fill=SOFT, outline=LINE, width=2)
        d.text((x + 22, 497), s, font=ft, fill=MAIN_DARK, anchor='lm')
        x += w + 14
    d.text((80, 566), 'chinjo-action.vercel.app', font=font('YuGothM.ttc', 22), fill=MUTED)
    img.save(os.path.join(ROOT, out), optimize=True)


# 手順とできあがる書類を見せるカード（おまかせ）
STEP_CARDS = [
    # (書き出す先, 上の小さな見出し, 大見出し, 手順, 自動でそろうもの)
    ('omakase-og.png', 'おまかせで3つの議会に郵送する',
     '押すのは2回。3議会ぶんを1つのPDFに。',
     ['くじを引く', 'PDFを保存', '署名して郵送'],
     ['陳情書', '送付状', '宛名ラベル', '意見書の案', '出し方メモ']),
]


def draw_steps(out, crumb, title, steps, outputs, cost=None):
    k = 22 if cost else 0  # 費用の行を入れるときは、手順から下を少し上に詰める
    img = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(BG_FROM, BG_TO)))
    d.rectangle([0, 0, 16, H], fill=MAIN)
    x0, y0 = 80, 56
    d.rounded_rectangle([x0, y0, x0 + 64, y0 + 64], radius=14, fill=MAIN)
    d.rectangle([x0 + 18, y0 + 13, x0 + 46, y0 + 51], fill='#fff')
    for i, w in enumerate([20, 20, 13]):
        d.rectangle([x0 + 23, y0 + 22 + i * 9, x0 + 23 + w, y0 + 25 + i * 9], fill=MAIN)
    d.text((x0 + 84, y0 + 4), '陳情アクション', font=font('YuGothB.ttc', 26), fill=MAIN_DARK)
    d.text((x0 + 84, y0 + 36), crumb, font=font('YuGothM.ttc', 22), fill=MUTED)

    size = 60
    while d.textlength(title, font=font('YuGothB.ttc', size)) > W - 160:
        size -= 2
    d.text((80, 165), title, font=font('YuGothB.ttc', size), fill=INK)

    # 手順（番号つきの箱を矢印でつなぐ）
    fs, fn = font('YuGothB.ttc', 30), font('YuGothB.ttc', 26)
    bw, gap, top = 300, 50, 270 - k
    for i, s in enumerate(steps):
        x = 80 + i * (bw + gap)
        d.rounded_rectangle([x, top, x + bw, top + 96], radius=18, fill='#fff', outline=LINE, width=2)
        cx, cy = x + 44, top + 48
        d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=MAIN)
        d.text((cx, cy), str(i + 1), font=fn, fill='#fff', anchor='mm')
        d.text((x + 80, cy), s, font=fs, fill=INK, anchor='lm')
        if i < len(steps) - 1:
            ax = x + bw + 12
            d.polygon([(ax, cy - 13), (ax + 26, cy), (ax, cy + 13)], fill=MAIN)

    # 自動でそろうもの
    d.text((80, 418 - 2 * k), '自動でそろうもの', font=font('YuGothB.ttc', 24), fill=MUTED)
    ft, x = font('YuGothB.ttc', 26), 80
    for s in outputs:
        w = d.textlength(s, font=ft) + 44
        d.rounded_rectangle([x, 456 - 2 * k, x + w, 510 - 2 * k], radius=27, fill=SOFT, outline=LINE, width=2)
        d.text((x + 22, 483 - 2 * k), s, font=ft, fill=MAIN_DARK, anchor='lm')
        x += w + 14
    if cost:
        d.text((80, 498), cost, font=font('YuGothB.ttc', 28), fill=MAIN_DARK)
    d.text((80, 560 + k), 'chinjo-action.vercel.app　登録不要・無料・住所氏名はサーバーに送りません',
           font=font('YuGothM.ttc', 22), fill=MUTED)
    img.save(os.path.join(ROOT, out), optimize=True)

# トップのカード：4つの方法（templates/pillars.json の name・goal と同じ言い方）。小さく表示されても読めるよう、字を大きくして2×2に並べる
PILLARS = [
    ('1', '陳情・請願', 'ルールや予算を変えてほしい'),
    ('2', '要望書（役所あて）', '窓口ややり方を直してほしい'),
    ('3', '議員への手紙', '議員に知ってほしい'),
    ('4', 'パブコメ', '募集中の案に意見したい'),
]
TOP_ALT = ('陳情アクションの案内図：議会・役所・議員に、声を届けよう。4つの方法から選べます。'
           '1 陳情・請願（ルールや予算を変えてほしい）、2 要望書（役所あて）、3 議員への手紙、4 パブコメ。')


def draw_pillars(out='og-image.png'):
    img = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(BG_FROM, BG_TO)))
    d.rectangle([0, 0, 16, H], fill=MAIN)
    x0, y0 = 80, 44
    d.rounded_rectangle([x0, y0, x0 + 64, y0 + 64], radius=14, fill=MAIN)
    d.rectangle([x0 + 18, y0 + 13, x0 + 46, y0 + 51], fill='#fff')
    for i, w in enumerate([20, 20, 13]):
        d.rectangle([x0 + 23, y0 + 22 + i * 9, x0 + 23 + w, y0 + 25 + i * 9], fill=MAIN)
    d.text((x0 + 84, y0 + 32), '陳情アクション', font=font('YuGothB.ttc', 40), fill=MAIN_DARK, anchor='lm')
    d.text((80, 128), '議会・役所・議員に、声を届けよう', font=font('YuGothB.ttc', 64), fill=INK)
    d.text((80, 218), '目的に合う方法を、4つから選べます', font=font('YuGothM.ttc', 34), fill=MUTED)

    cw, ch, gx, gy, top = 508, 128, 36, 24, 282
    fn, fname, fgoal = font('YuGothB.ttc', 34), font('YuGothB.ttc', 42), font('YuGothM.ttc', 28)
    for i, (no, name, goal) in enumerate(PILLARS):
        x, y = 80 + (i % 2) * (cw + gx), top + (i // 2) * (ch + gy)
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=20, fill='#fff', outline=LINE, width=2)
        cx, cy = x + 52, y + ch // 2
        d.ellipse([cx - 28, cy - 28, cx + 28, cy + 28], fill=MAIN)
        d.text((cx, cy), no, font=fn, fill='#fff', anchor='mm')
        d.text((x + 100, y + 44), name, font=fname, fill=INK, anchor='lm')
        d.text((x + 100, y + 92), goal, font=fgoal, fill=MUTED, anchor='lm')
    d.text((80, 586), 'chinjo-action.vercel.app　登録不要・無料', font=font('YuGothM.ttc', 26), fill=MUTED)
    img.save(os.path.join(ROOT, out), optimize=True)


if __name__ == '__main__':
    draw_pillars()
    print('og-image.png')
    if sys.argv[1:] == ['top']:
        sys.exit(0)
    for card in STEP_CARDS:
        draw_steps(*card)
        print(card[0])
    for card in CARDS:
        draw_card(*card)
        print(card[0])
