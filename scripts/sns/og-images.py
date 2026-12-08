# リンクカード（og:image、1200×630）を作る。サイトのトップとテーマのページの見出しに合わせている。
#   python scripts/sns/og-images.py
# Windows の游ゴシック（YuGothB.ttc・YuGothM.ttc）を使う。見出しを変えたら、ここも直して作り直す。
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'site')
FONTS = 'C:/Windows/Fonts'
W, H = 1200, 630
MAIN, MAIN_DARK, INK, MUTED = '#8b2e3c', '#6e2230', '#20262b', '#65707a'
BG_FROM, BG_TO, SOFT, LINE = (244, 246, 247), (233, 237, 239), '#f6eaec', '#dcb3ba'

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


def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name), size)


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


# 手順とできあがる書類を見せるカード（トップ・おまかせ）
STEP_CARDS = [
    # (書き出す先, 上の小さな見出し, 大見出し, 手順, 自動でそろうもの)
    ('og-image.png', '6つのテーマから選べます',
     '地方議会への陳情書を、選ぶだけで。',
     ['内容を選ぶ', '議会を選ぶ', 'PDFで印刷'],
     ['陳情書', '送付状', '宛名', '出し方メモ', 'Word版も'],
     # 金額は index.html の「費用の目安」の表と合わせる
     '費用の目安：陳情5件を1つの議会に郵送して約480円（印刷・封筒・切手こみ）'),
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


if __name__ == '__main__':
    for card in STEP_CARDS:
        draw_steps(*card)
        print(card[0])
    for card in CARDS:
        draw_card(*card)
        print(card[0])
