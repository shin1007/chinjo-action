// FAX で陳情・要望を出せる議会・自治体の FAX 番号（scripts/data/fax-crawl.js が書く。手で直さない）。
// 公式の案内ページ・議会のページ・公式サイトのトップ、事務局の返事のメールの署名にあった番号を機械的に読み取ったもの。
// キー：data/tel.js と同じ → { c：議会事務局（陳情）, y：役所（要望） } = [番号, 載っていたページ（空は事務局の返事）]
window.FAX = {
"兵庫県":{
"赤穂市":{"y":["0791-43-6892","https://www.city.ako.lg.jp/shise/kocho/koe.html"]}
},
"北海道":{
"根室市":{"y":["0153-24-8692","https://www.city.nemuro.hokkaido.jp/lifeinfo/kakuka/soumubu/soumu/kouhoukoutyou/4711.html"]},
"空知郡南富良野町":{"c":["0167-52-2200","https://www.town.minamifurano.hokkaido.jp/gikai/"]}
},
"和歌山県":{
"新宮市":{"y":["0735-23-0784","https://www.city.shingu.lg.jp/info/241"]}
},
"埼玉県":{
"久喜市":{"y":["0480-22-3319","https://www.city.kuki.lg.jp/shisei/koho_kocho/meyasubako/index.html"]}
},
"大阪府":{
"堺市":{"y":["072-228-7444","https://www.city.sakai.lg.jp/shisei/koho/kocho/shiseihenoteianbako/index.html"]}
},
"岐阜県":{
"岐阜市":{"y":["0120-43-3707","https://www.city.gifu.lg.jp/info/kouchou/1008456/1008457/index.html"]}
},
"愛知県":{
"稲沢市":{"y":["0587-23-1489","https://www.city.inazawa.aichi.jp/0000002436.html"]}
},
"東京都":{
"国分寺市":{"y":["042-324-0906","https://www.city.kokubunji.tokyo.jp/shisei/kouchou/1000078.html"]},
"府中市":{"c":["042-364-5415","https://www.city.fuchu.tokyo.jp/gyosei/soshiki/gikai/giji.html"],"y":["042-366-1715","https://www.city.fuchu.tokyo.jp/shiminnokoe/sicho_l.html"]},
"立川市":{"y":["042-521-2653","https://www.city.tachikawa.lg.jp/shisei/sanka/1006065/1006433.html"]},
"西東京市":{"y":["042-468-5678","https://www.city.nishitokyo.lg.jp/siseizyoho/mayor/ask/tegami.html"]}
},
"茨城県":{
"つくば市":{"y":["029-868-7628","https://www.city.tsukuba.lg.jp/soshikikarasagasu/shichokoshitsukochoshitsu/gyomuannai/2/1002673.html"]},
"取手市":{"y":["0297-73-5995","https://www.city.toride.ibaraki.jp/shimin-sodan/shise/kohokocho/shisetegen/tegencorner.html"]}
},
"鳥取県":{
"東伯郡琴浦町":{"c":["0858-52-1718","https://www.town.kotoura.tottori.jp/docs/2026061100020/"]}
}
};
