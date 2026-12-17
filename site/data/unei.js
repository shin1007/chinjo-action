// 運営が自分で出した陳情・要望・政党への提言の記録と予定（/unei に表示し、作成画面の項目にも「運営が提出済み」の札を付ける）。
// 出したら sent に足す（date は日本時間の YYYY-MM-DD。曜日は表示のときに計算する）。forms.rounds の status：planned＝出す予定／done＝出した／tentative＝仮の予定／postponed＝延期（日は未定）。
window.UNEI = {
 "sent": [
  {
   "date": "2026-11-26",
   "to": "チームみらい",
   "via": "政策についてのご意見（AIインタビュー・非公開で提出）",
   "title": "地方議会の陳情・請願の受け付け方を共通の形で公開し、電子申請でも審査の対象にすること"
  },
  {
   "date": "2026-11-26",
   "to": "チームみらい",
   "via": "政策についてのご意見（AIインタビュー・非公開で提出）",
   "ask": "n_restore",
   "theme": "kodomo"
  }
 ],
 "mirai": {
  "start": "2026-11-26",
  "everyDays": 7,
  "url": "https://interview.team-mir.ai/interview/policy-request",
 "paused": {
  "since": "2026-12-17",
  "reason": "チームみらいの政策提案の受け付けが止まっているため"
 },
  "order": [
   "n_restore",
   "n_joint",
   "n_reform",
   "n_lawyer",
   "n_criminal",
   "n_prosecution_stats",
   "n_gov_info",
   "n_court",
   "n_chosakan",
   "n_support",
   "n_contact_stats",
   "n_advance",
   "n_counsel",
   "n_voice",
   "n_childrep",
   "n_urgent",
   "n_dvmeasure",
   "n_genderplan",
   "n_morahara",
   "n_tempcare",
   "n_lawyer_info",
   "n_welfare",
   "n_insurance",
   "n_foreign_birth",
   "n_land",
   "n_overstay",
   "n_entry_screening",
   "n_welfare_residence",
   "n_deport_criminals",
   "n_foreign_crime_prosecution",
   "n_trainee_employer",
   "n_kanri",
   "n_candidate_nationality",
   "n_civil_service_nationality",
   "n_tsusho",
   "n_hate_equal",
   "n_family_open",
   "n_family_stats",
   "n_sentence_sex",
   "n_appointment",
   "n_review",
   "n_lay",
   "n_complaint",
   "n_mediator",
   "n_bar_statement",
   "n_neutral",
   "n_dv_men",
   "n_dv_shelter_neutral",
   "n_suicide",
   "n_social",
   "n_dv_bias",
   "n_dv_preamble",
   "n_rousai",
   "n_juryo",
   "n_joshiwaku",
   "n_ratio",
   "n_kyogi",
   "n_men_bureau",
   "n_wakamono",
   "n_kaishun",
   "n_tobacco",
   "n_alcohol",
   "n_alcohol_label",
   "n_sugar",
   "n_pachinko",
   "n_aed_women",
   "n_school_tax",
   "n_religion_tax",
   "n_private_free",
   "n_npo",
   "n_regular_teacher",
   "n_teacher_info",
   "n_media_graph",
   "n_media_correction",
   "n_vehicle_noise",
   "n_vehicle_light"
  ],
  "themeOf": {
   "n_restore": "kodomo",
   "n_joint": "kodomo",
   "n_reform": "kodomo",
   "n_lawyer": "kodomo",
   "n_criminal": "kodomo",
   "n_prosecution_stats": "kodomo",
   "n_gov_info": "kodomo",
   "n_court": "kodomo",
   "n_chosakan": "kodomo",
   "n_support": "kodomo",
   "n_contact_stats": "kodomo",
   "n_advance": "kodomo",
   "n_counsel": "kodomo",
   "n_voice": "kodomo",
   "n_childrep": "kodomo",
   "n_urgent": "kodomo",
   "n_dvmeasure": "kodomo",
   "n_genderplan": "kodomo",
   "n_morahara": "kodomo",
   "n_tempcare": "kodomo",
   "n_lawyer_info": "kodomo",
   "n_welfare": "nihonjin",
   "n_insurance": "nihonjin",
   "n_foreign_birth": "nihonjin",
   "n_land": "nihonjin",
   "n_overstay": "nihonjin",
   "n_entry_screening": "nihonjin",
   "n_welfare_residence": "nihonjin",
   "n_deport_criminals": "nihonjin",
   "n_foreign_crime_prosecution": "nihonjin",
   "n_trainee_employer": "nihonjin",
   "n_kanri": "nihonjin",
   "n_candidate_nationality": "nihonjin",
   "n_civil_service_nationality": "nihonjin",
   "n_tsusho": "nihonjin",
   "n_hate_equal": "nihonjin",
   "n_family_open": "shiho",
   "n_family_stats": "shiho",
   "n_sentence_sex": "shiho",
   "n_appointment": "shiho",
   "n_review": "shiho",
   "n_lay": "shiho",
   "n_complaint": "shiho",
   "n_mediator": "shiho",
   "n_bar_statement": "shiho",
   "n_neutral": "dansei",
   "n_dv_men": "dansei",
   "n_dv_shelter_neutral": "dansei",
   "n_suicide": "dansei",
   "n_social": "dansei",
   "n_dv_bias": "dansei",
   "n_dv_preamble": "dansei",
   "n_rousai": "dansei",
   "n_juryo": "dansei",
   "n_joshiwaku": "dansei",
   "n_ratio": "dansei",
   "n_kyogi": "dansei",
   "n_men_bureau": "dansei",
   "n_wakamono": "dansei",
   "n_kaishun": "dansei",
   "n_tobacco": "kenko",
   "n_alcohol": "kenko",
   "n_alcohol_label": "kenko",
   "n_sugar": "kenko",
   "n_pachinko": "kenko",
   "n_aed_women": "kenko",
   "n_school_tax": "sonota",
   "n_religion_tax": "sonota",
   "n_private_free": "sonota",
   "n_npo": "sonota",
   "n_regular_teacher": "sonota",
   "n_teacher_info": "sonota",
   "n_media_graph": "sonota",
   "n_media_correction": "sonota",
   "n_vehicle_noise": "sonota",
   "n_vehicle_light": "sonota"
  }
 },
 "forms": {
  "everyMonths": 3,
  "themes": [
   "kodomo",
   "dansei",
   "nihonjin",
   "shiho",
   "kenko",
   "sonota"
  ],
  "rounds": [
   {
    "date": "2026-11-26",
    "theme": "kodomo",
    "chinjo": "n_restore",
    "yobo": "l_school",
    "status": "postponed",
    "note": "2026年11月26日の予定だったが、まだ出していない。項目の調査を進めてから出す（日は未定）"
   },
   {
    "date": "2027-01-04",
    "theme": "dansei",
    "status": "tentative",
    "note": "陳情番号の1番を狙う時期。番号の振り直しの時期は議会ごとに確かめてから決める"
   }
  ],
  "targets": [
   {
    "kind": "chinjo",
    "id": "秋田県/能代市",
    "to": "能代市議会",
    "handling": "distribute",
    "page": "https://www.city.noshiro.lg.jp/city/gikai/seigan-chinjo/1403",
    "form": "",
    "skip": "案内にオンラインで出せるとあるが、フォームへのリンクが見つからない（2026年11月26日）"
   },
   {
    "kind": "chinjo",
    "id": "茨城県/水戸市",
    "to": "水戸市議会",
    "handling": "distribute",
    "page": "https://www.city.mito.lg.jp/site/gikai/4603.html",
    "form": "https://apply.e-tumo.jp/city-mito-ibaraki-u/offer/offerList_detail?tempSeq=62710"
   },
   {
    "kind": "chinjo",
    "id": "茨城県/日立市",
    "to": "日立市議会",
    "handling": "distribute",
    "page": "https://www.city.hitachi.lg.jp/gikai/seigan_chinjo/1003701.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "埼玉県/鶴ヶ島市",
    "to": "鶴ヶ島市議会",
    "handling": "distribute",
    "page": "https://www.city.tsurugashima.lg.jp/gikai/page001144.html",
    "form": "https://logoform.jp/form/chro/958143"
   },
   {
    "kind": "chinjo",
    "id": "東京都/三鷹市",
    "to": "三鷹市議会",
    "handling": "distribute",
    "page": "https://www.gikai.city.mitaka.tokyo.jp/citizen/petition.html",
    "form": "https://logoform.jp/form/ejBZ/915218"
   },
   {
    "kind": "chinjo",
    "id": "神奈川県/相模原市",
    "to": "相模原市議会",
    "handling": "distribute",
    "page": "https://www.sagamihara-shigikai.jp/doc/2013120600324/",
    "form": "https://logoform.jp/form/oWjU/1530585"
   },
   {
    "kind": "chinjo",
    "id": "神奈川県/秦野市",
    "to": "秦野市議会",
    "handling": "distribute",
    "page": "https://www.city.hadano.kanagawa.jp/gikai/seigan-chinjo/2412.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "長野県/上伊那郡辰野町",
    "to": "上伊那郡辰野町議会",
    "handling": "distribute",
    "page": "https://www.town.tatsuno.lg.jp/gyosei/soshiki/gikaijimukyoku/choseijoho/1/2414.html",
    "form": "http://apply.e-tumo.jp/town-tatsuno-nagano-u/offer/offerList_detail?tempSeq=53916"
   },
   {
    "kind": "chinjo",
    "id": "静岡県/静岡市",
    "to": "静岡市議会",
    "handling": "distribute",
    "page": "https://www.city.shizuoka.lg.jp/gikai/s006687.html",
    "form": "https://logoform.jp/form/79j2/1509565"
   },
   {
    "kind": "chinjo",
    "id": "愛知県/岡崎市",
    "to": "岡崎市議会",
    "handling": "distribute",
    "page": "https://www.city.okazaki.lg.jp/shigikai/seigan/1009852.html",
    "form": "https://ttzk.graffer.jp/city-okazaki/smart-apply/apply-procedure-alias/chinjyo"
   },
   {
    "kind": "chinjo",
    "id": "愛知県/豊川市",
    "to": "豊川市議会",
    "handling": "distribute",
    "page": "https://www.city.toyokawa.lg.jp/shisei/shigikai/1/15956.html",
    "form": "https://ttzk.graffer.jp/city-toyokawa/smart-apply/apply-procedure-alias/chinjo-teshutsu/door"
   },
   {
    "kind": "chinjo",
    "id": "兵庫県/神戸市",
    "to": "神戸市議会",
    "handling": "distribute",
    "page": "https://www.city.kobe.lg.jp/a91127/shise/municipal/seigann_tinnjyou/seigan.html",
    "form": "",
    "mail": "Word の様式に入れて印刷・署名して郵送。市外からの郵送の陳情は要望書として扱う、と案内にある"
   },
   {
    "kind": "chinjo",
    "id": "兵庫県/西宮市",
    "to": "西宮市議会",
    "handling": "distribute",
    "page": "https://www.nishi.or.jp/nishinomiyashigikai/you/seiganteishutsu.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "兵庫県/宝塚市",
    "to": "宝塚市議会",
    "handling": "distribute",
    "page": "https://www.city.takarazuka.hyogo.jp/1060687/gikai/minnanogikai/1000990.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "福島県/伊達市",
    "to": "伊達市長",
    "handling": "accept",
    "page": "https://www.city.fukushima-date.lg.jp/soshiki/5/1162.html",
    "form": "",
    "skip": "公式の案内に「市内に住む人・通勤・通学する人」とあり、ほかの地域の運営者は出せないため除く"
   },
   {
    "kind": "yobo",
    "id": "神奈川県/横浜市",
    "to": "横浜市長",
    "handling": "accept",
    "page": "https://www.city.yokohama.lg.jp/kocho/teian.html",
    "form": "https://shinsei.city.yokohama.lg.jp/cu/141003/ea/residents/procedures/apply/43e04da1-b2d8-4e4b-b1d3-27ab820f9c3d/start",
    "skip": "フォームが横浜市民だけのもの（2026年11月26日に運営者が確かめた）"
   },
   {
    "kind": "yobo",
    "id": "神奈川県/平塚市",
    "to": "平塚市長",
    "handling": "accept",
    "page": "https://www.city.hiratsuka.kanagawa.jp/kocho/page-c_01456.html",
    "form": "https://dshinsei.e-kanagawa.lg.jp/142034-u/offer/offerList_detail?tempSeq=120645"
   },
   {
    "kind": "chinjo",
    "id": "岩手県/北上市",
    "to": "北上市議会",
    "handling": "distribute",
    "page": "https://www.city.kitakami.iwate.jp/life/kitakamishigikai/gikainittei_shingikekka/9525.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "千葉県/成田市",
    "to": "成田市議会",
    "handling": "distribute",
    "page": "https://www.city.narita.chiba.jp/gikai/index0087.html",
    "form": "https://logoform.jp/form/kR3j/633403"
   },
   {
    "kind": "chinjo",
    "id": "愛知県/豊橋市",
    "to": "豊橋市議会",
    "handling": "review",
    "page": "https://www.city.toyohashi.lg.jp/8134.htm",
    "form": "https://ttzk.graffer.jp/city-toyohashi/smart-apply/apply-procedure-alias/chinjyo"
   },
   {
    "kind": "chinjo",
    "id": "島根県/浜田市",
    "to": "浜田市議会",
    "handling": "review",
    "page": "https://www.city.hamada.shimane.jp/www/gikai/contents/1731023779477/index.html",
    "form": "https://ttzk.graffer.jp/city-hamada/smart-apply/apply-procedure-alias/tinzyou"
   },
   {
    "kind": "yobo",
    "id": "埼玉県/八潮市",
    "to": "八潮市長",
    "handling": "accept",
    "page": "https://www.city.yashio.lg.jp/shisei/koho_kocho/shiminnokoe/index.html",
    "form": "https://www.city.yashio.lg.jp/cgi-bin/formmail/formmail.cgi?d=koebox"
   },
   {
    "kind": "yobo",
    "id": "千葉県/成田市",
    "to": "成田市長",
    "handling": "accept",
    "page": "https://www.city.narita.chiba.jp/shisei/page101500.html",
    "form": "https://logoform.jp/form/kR3j/1871104"
   },
   {
    "kind": "yobo",
    "id": "千葉県/佐倉市",
    "to": "佐倉市長",
    "handling": "accept",
    "page": "https://www.city.sakura.lg.jp/soshiki/hishoka/96/4696.html",
    "form": "https://www.city.sakura.lg.jp/cgi-bin/inquiry.php/9?page_no=4696"
   },
   {
    "kind": "yobo",
    "id": "東京都/狛江市",
    "to": "狛江市長",
    "handling": "accept",
    "page": "https://www.city.komae.tokyo.jp/index.cfm/50,0,413,html",
    "form": "https://www.city.komae.tokyo.jp/index.cfm/50,73918,413,html"
   },
   {
    "kind": "yobo",
    "id": "福井県/鯖江市",
    "to": "鯖江市長",
    "handling": "accept",
    "page": "https://www.city.sabae.fukui.jp/about_city/shichonoheya/mayor.html",
    "form": "https://www.city.sabae.fukui.jp/cgi-bin/formmail/formmail.cgi?d=Mayorsabae_inq"
   },
   {
    "kind": "yobo",
    "id": "長野県/上水内郡飯綱町",
    "to": "上水内郡飯綱町長",
    "handling": "accept",
    "page": "https://www.town.iizuna.nagano.jp/docs/874.html",
    "form": "https://www.town.iizuna.nagano.jp/inquiry/"
   },
   {
    "kind": "yobo",
    "id": "山口県/周南市",
    "to": "周南市長",
    "handling": "accept",
    "page": "https://www.city.shunan.lg.jp/soshiki/3/3906.html",
    "form": "https://logoform.jp/form/mn2n/896981"
   },
   {
    "kind": "yobo",
    "id": "愛媛県/新居浜市",
    "to": "新居浜市長",
    "handling": "accept",
    "page": "https://www.city.niihama.lg.jp/soshiki/hisyokouhou/siminnokoe.html",
    "form": "https://www.city.niihama.lg.jp/ques/questionnaire.php?openid=7"
   },
   {
    "kind": "yobo",
    "id": "北海道/根室市",
    "to": "根室市長",
    "handling": "accept",
    "page": "https://www.city.nemuro.hokkaido.jp/lifeinfo/kakuka/soumubu/soumu/kouhoukoutyou/4711.html",
    "form": "https://www.city.nemuro.hokkaido.jp/cgi-bin/inquiry.php/49?page_no=4711"
   },
   {
    "kind": "yobo",
    "id": "青森県/東津軽郡外ヶ浜町",
    "to": "東津軽郡外ヶ浜町長",
    "handling": "accept",
    "page": "https://www.town.sotogahama.lg.jp/gyosei/koutyou/",
    "form": "https://apply.e-tumo.jp/town-sotogahama-aomori-u/offer/offerList_detail?tempSeq=10136"
   },
   {
    "kind": "yobo",
    "id": "埼玉県/上尾市",
    "to": "上尾市長",
    "handling": "accept",
    "page": "https://www.city.ageo.lg.jp/page/4-hagaki.html",
    "form": "https://www.city.ageo.lg.jp/ques/questionnaire.php?openid=309"
   },
   {
    "kind": "yobo",
    "id": "神奈川県/茅ヶ崎市",
    "to": "茅ヶ崎市長",
    "handling": "accept",
    "page": "https://www.city.chigasaki.kanagawa.jp/1052150/soudan/1003933.html",
    "form": "https://www.city.chigasaki.kanagawa.jp/cgi-bin/enquetes/83a27c88f0df4cd787a44c8b6cbef9d6"
   },
   {
    "kind": "yobo",
    "id": "静岡県/富士宮市",
    "to": "富士宮市長",
    "handling": "accept",
    "page": "https://www.city.fujinomiya.lg.jp/municipal_government/llti2b000000271s.html",
    "form": "https://logoform.jp/form/GgrE/shichohenotegami"
   },
   {
    "kind": "yobo",
    "id": "愛知県/常滑市",
    "to": "常滑市長",
    "handling": "accept",
    "page": "https://www.city.tokoname.aichi.jp/shisei/koho/1001617.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "千葉県/八千代市",
    "to": "八千代市議会",
    "handling": "distribute",
    "page": "https://www.city.yachiyo.lg.jp/site/yachiyosigikai/4151.html",
    "form": "https://apply.e-tumo.jp/city-yachiyo-chiba-u/offer/offerList_detail?tempSeq=47906"
   },
   {
    "kind": "chinjo",
    "id": "三重県/四日市市",
    "to": "四日市市議会",
    "handling": "distribute",
    "page": "https://www.city.yokkaichi.lg.jp/www/contents/1001000002962/index.html",
    "form": "https://logoform.jp/form/7p72/896170"
   },
   {
    "kind": "yobo",
    "id": "群馬県/北群馬郡吉岡町",
    "to": "北群馬郡吉岡町長",
    "handling": "accept",
    "page": "https://www.town.yoshioka.lg.jp/form/",
    "form": "https://www.town.yoshioka.lg.jp/form/"
   },
   {
    "kind": "chinjo",
    "id": "宮城県/宮城郡松島町",
    "to": "宮城郡松島町議会",
    "handling": "accept",
    "page": "https://www.town.miyagi-matsushima.lg.jp/site/gikai/1450.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "福島県/郡山市",
    "to": "郡山市議会",
    "handling": "distribute",
    "page": "https://www.city.koriyama.lg.jp/site/gikai/2722.html",
    "form": "https://lgpos.task-asp.net/cu/072036/ea/residents/procedures/apply/0235a284-df31-4831-b663-4fd2300034a3/start"
   },
   {
    "kind": "chinjo",
    "id": "福島県/双葉郡富岡町",
    "to": "双葉郡富岡町議会",
    "handling": "distribute",
    "page": "",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "千葉県/佐倉市",
    "to": "佐倉市議会",
    "handling": "distribute",
    "page": "https://sakurashigikai.gijiroku.com/seiganchinjo.asp",
    "form": "https://apply.e-tumo.jp/city-sakura-chiba-u/offer/offerList_detail?tempSeq=61436"
   },
   {
    "kind": "chinjo",
    "id": "神奈川県/藤沢市",
    "to": "藤沢市議会",
    "handling": "distribute",
    "page": "http://shigikai.city.fujisawa.kanagawa.jp/g07_Seigan.asp",
    "form": "https://dshinsei.e-kanagawa.lg.jp/142051-u/offer/offerList_detail?tempSeq=119489"
   },
   {
    "kind": "chinjo",
    "id": "神奈川県/茅ヶ崎市",
    "to": "茅ヶ崎市議会",
    "handling": "distribute",
    "page": "https://www.city.chigasaki.kanagawa.jp/gikai/1066595/index.html",
    "form": "https://dshinsei.e-kanagawa.lg.jp/142077-u/offer/offerList_detail?tempSeq=104066"
   },
   {
    "kind": "chinjo",
    "id": "新潟県/長岡市",
    "to": "長岡市議会",
    "handling": "distribute",
    "page": "https://www.city.nagaoka.niigata.jp/shigikai/dasikata.html",
    "form": "https://logoform.jp/form/P5EF/500058"
   },
   {
    "kind": "chinjo",
    "id": "大阪府/摂津市",
    "to": "摂津市議会",
    "handling": "distribute",
    "page": "http://www2.city.settsu.osaka.jp/gikai/seigan.php",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "鳥取県/倉吉市",
    "to": "倉吉市議会",
    "handling": "accept",
    "page": "https://www.city.kurayoshi.lg.jp/6589.htm",
    "form": "https://apply.e-tumo.jp/city-kurayoshi-tottori-u/offer/offerList_detail?tempSeq=12946"
   },
   {
    "kind": "chinjo",
    "id": "長崎県/@",
    "to": "長崎県議会",
    "handling": "accept",
    "page": "https://www.pref.nagasaki.jp/gikai/5030.html",
    "form": "https://apply.e-tumo.jp/pref-nagasaki-u/offer/offerList_detail?tempSeq=4232"
   },
   {
    "kind": "yobo",
    "id": "宮城県/宮城郡松島町",
    "to": "宮城郡松島町長",
    "handling": "accept",
    "page": "https://www.town.miyagi-matsushima.lg.jp/soshiki/4/index.html",
    "form": "https://www.town.miyagi-matsushima.lg.jp/form/detail.php?sec_sec1=4"
   },
   {
    "kind": "yobo",
    "id": "千葉県/山武郡芝山町",
    "to": "山武郡芝山町長",
    "handling": "accept",
    "page": "https://www.town.shibayama.lg.jp/0000001876.html",
    "form": "https://www.town.shibayama.lg.jp/module/shareform.php?so_cd=5-2-0-0-0"
   },
   {
    "kind": "yobo",
    "id": "愛知県/知多市",
    "to": "知多市長",
    "handling": "accept",
    "page": "https://www.city.chita.lg.jp/contact/shichou/",
    "form": "https://www.city.chita.lg.jp/contact/shichou/88/"
   },
   {
    "kind": "yobo",
    "id": "和歌山県/新宮市",
    "to": "新宮市長",
    "handling": "accept",
    "page": "https://www.city.shingu.lg.jp/info/241",
    "form": "https://www.city.shingu.lg.jp/forms/inquireaccept/edit/3"
   },
   {
    "kind": "yobo",
    "id": "長崎県/大村市",
    "to": "大村市長",
    "handling": "accept",
    "page": "https://www.city.omura.nagasaki.jp/voice/index.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "宮城県/@",
    "to": "宮城県議会",
    "handling": "accept",
    "page": "https://www.pref.miyagi.jp/site/kengikai/seigan.html",
    "form": "https://logoform.jp/form/GQGB/895987"
   },
   {
    "kind": "chinjo",
    "id": "千葉県/旭市",
    "to": "旭市議会",
    "handling": "accept",
    "page": "https://www.city.asahi.lg.jp/soshiki/23/1156.html",
    "form": "https://app.oss.myna.go.jp/Application/procdetail/initGet?UF/1HFrjVEs8dbwpl5WMs6zsgAR+yY1WSR6K0HAqSWy6ZsLglxMK8IYK52z6GP4WYvQn2cxulz4ZMYpDjahB65WsLuJo/hvqfL4YSfu0Hzd6jzrSCLeuruXAP1pmUolqdI2yjZdboigHrLa4GYTTFA=="
   },
   {
    "kind": "chinjo",
    "id": "新潟県/加茂市",
    "to": "加茂市議会",
    "handling": "accept",
    "page": "https://www.city.kamo.niigata.jp/docs/30337.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "長野県/@",
    "to": "長野県議会",
    "handling": "accept",
    "page": "https://www.pref.nagano.lg.jp/gikai/chosa/gaiyo/tetsuzuki.html",
    "form": "https://apply.e-tumo.jp/pref-nagano-u/offer/offerList_detail?tempSeq=41772"
   },
   {
    "kind": "chinjo",
    "id": "和歌山県/田辺市",
    "to": "田辺市議会",
    "handling": "accept",
    "page": "https://www.city.tanabe.lg.jp/soshiki/gikai/annai_oshirase/2006.html",
    "form": "https://logoform.jp/form/nAhC/830172"
   },
   {
    "kind": "chinjo",
    "id": "高知県/四万十市",
    "to": "四万十市議会",
    "handling": "distribute",
    "page": "https://city.shimanto.gsl-service.net/globalmenu/2017080300027/",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "茨城県/神栖市",
    "to": "神栖市長",
    "handling": "accept",
    "page": "https://www.city.kamisu.ibaraki.jp/shisei/kocho/1003094.html",
    "form": "https://apply.e-tumo.jp/city-kamisu-ibaraki-u/profile/userLogin_initDisplay?nextURL=CqTLFdO4voYB3vHIqvg0wt7dRrdLP0zYtUINsUzZVMsQBNjlCWSX%2B6KcodZhSel4hX9vxWkQF8Ip%0D%0AEvl9vw8Cg4hSjU7mMy7xIOxt9fj%2FTi%2B%2FOrIgvVUkkw%3D%3D%2FFG4CDiBoKY%3D%0D%0A"
   },
   {
    "kind": "yobo",
    "id": "栃木県/下野市",
    "to": "下野市長",
    "handling": "accept",
    "page": "https://www.city.shimotsuke.lg.jp/0031/info-0000002490-3.html",
    "form": "https://lgpos.task-asp.net/cu/092169/ea/residents/procedures/apply/2e449eb5-fc67-408f-9ac1-3f011dbc73b9/start"
   },
   {
    "kind": "yobo",
    "id": "高知県/宿毛市",
    "to": "宿毛市長",
    "handling": "accept",
    "page": "https://www.city.sukumo.kochi.jp/docs-05/p0101240601.html",
    "form": "https://apply.e-tumo.jp/city-sukumo-kochi-u/offer/offerList_detail?tempSeq=22659"
   },
   {
    "kind": "yobo",
    "id": "高知県/四万十市",
    "to": "四万十市長",
    "handling": "accept",
    "page": "https://www.city.shimanto.lg.jp/soshiki/4/4455.html",
    "form": "https://www.city.shimanto.lg.jp/ques/questionnaire.php?openid=11"
   },
   {
    "kind": "yobo",
    "id": "高知県/長岡郡本山町",
    "to": "長岡郡本山町長",
    "handling": "accept",
    "page": "https://www.town.motoyama.kochi.jp/soshikikarasagasu/somuka/gyoseihyoka/312.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "埼玉県/草加市",
    "to": "草加市議会",
    "handling": "distribute",
    "page": "http://www.soka-shigikai.jp/g07_Seigan.asp",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "埼玉県/桶川市",
    "to": "桶川市議会",
    "handling": "distribute",
    "page": "https://www.city.okegawa.lg.jp/shisei/shigikai/boushouseigan/index.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "東京都/世田谷区",
    "to": "世田谷区議会",
    "handling": "accept",
    "page": "https://www.city.setagaya.lg.jp/02030/18262.html",
    "form": "https://logoform.jp/form/JqMJ/554125"
   },
   {
    "kind": "chinjo",
    "id": "石川県/@",
    "to": "石川県議会",
    "handling": "accept",
    "page": "https://www.pref.ishikawa.lg.jp/gikai/hirakareta/seigan.html",
    "form": "https://ttzk.graffer.jp/pref-ishikawa/smart-apply/apply-procedure/2703911075288598420"
   },
   {
    "kind": "chinjo",
    "id": "福井県/勝山市",
    "to": "勝山市議会",
    "handling": "accept",
    "page": "https://www.city.katsuyama.fukui.jp/site/sigikai/list38-137.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "長野県/松本市",
    "to": "松本市議会",
    "handling": "distribute",
    "page": "https://www.city.matsumoto.nagano.jp/soshiki/213/56328.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "長野県/飯田市",
    "to": "飯田市議会",
    "handling": "distribute",
    "page": "https://www.city.iida.lg.jp/site/assembly/list200-584.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "岐阜県/各務原市",
    "to": "各務原市議会",
    "handling": "review",
    "page": "https://www.city.kakamigahara.lg.jp/shisei/shigikai/1006003/index.html",
    "form": "https://logoform.jp/form/en3w/622508"
   },
   {
    "kind": "chinjo",
    "id": "静岡県/伊東市",
    "to": "伊東市議会",
    "handling": "distribute",
    "page": "https://www.city.ito.shizuoka.jp/gyosei/soshikikarasagasu/gikaijimukyoku/shiseijoho/1/557.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "京都府/@",
    "to": "京都府議会",
    "handling": "distribute",
    "page": "https://www.pref.kyoto.jp/gikai/html/osirase/osirase3.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "大阪府/池田市",
    "to": "池田市議会",
    "handling": "accept",
    "page": "https://www.city.ikeda.osaka.jp/shisei_info/gikai/21043.html",
    "form": "https://logoform.jp/form/7xtY/1527128"
   },
   {
    "kind": "chinjo",
    "id": "兵庫県/神崎郡神河町",
    "to": "神崎郡神河町議会",
    "handling": "accept",
    "page": "https://www.town.kamikawa.hyogo.jp/0000000555.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "広島県/福山市",
    "to": "福山市議会",
    "handling": "accept",
    "page": "https://www.city.fukuyama.hiroshima.jp/soshiki/gikai/seigan-chinjyo.html",
    "form": "https://apply.e-tumo.jp/city-fukuyama-hiroshima-u/offer/offerList_detail?tempSeq=23314"
   },
   {
    "kind": "chinjo",
    "id": "山口県/@",
    "to": "山口県議会",
    "handling": "distribute",
    "page": "https://www.pref.yamaguchi.lg.jp/site/gikai/25273.html",
    "form": "https://shinsei.pref.yamaguchi.lg.jp/SdsShinsei/directCall.harp?target=tetuduki&lgCd=350001&shinseiFmtNo=030001&shinseiEdaban=01"
   },
   {
    "kind": "chinjo",
    "id": "高知県/@",
    "to": "高知県議会",
    "handling": "accept",
    "page": "https://gikai.pref.kochi.lg.jp/procedure/petition.html",
    "form": "https://apply.e-tumo.jp/pref-kochi-u/offer/offerList_detail?tempSeq=19298"
   },
   {
    "kind": "chinjo",
    "id": "福岡県/@",
    "to": "福岡県議会",
    "handling": "distribute",
    "page": "https://www.gikai.pref.fukuoka.lg.jp/site/oshirase/seigan.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "福岡県/宗像市",
    "to": "宗像市議会",
    "handling": "distribute",
    "page": "https://www.city.munakata.lg.jp/list00450.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "長崎県/東彼杵郡東彼杵町",
    "to": "東彼杵郡東彼杵町議会",
    "handling": "accept",
    "page": "https://www.town.higashisonogi.lg.jp/gyoseijoho/gikai/798.html",
    "form": "https://apply.e-tumo.jp/town-higashisonogi-nagasaki-u/offer/offerList_detail?tempSeq=5002"
   },
   {
    "kind": "chinjo",
    "id": "熊本県/荒尾市",
    "to": "荒尾市議会",
    "handling": "distribute",
    "page": "https://www.city.arao.lg.jp/shisei/senkyo-gikai-kansa/gikai/chinjo/",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "宮崎県/日南市",
    "to": "日南市議会",
    "handling": "distribute",
    "page": "https://www.city.nichinan.lg.jp/gyoseijoho/nichinanshigikai/8/2912.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "岩手県/気仙郡住田町",
    "to": "気仙郡住田町長",
    "handling": "accept",
    "page": "",
    "form": "https://www.town.sumita.iwate.jp/inquiry/1/"
   },
   {
    "kind": "yobo",
    "id": "秋田県/横手市",
    "to": "横手市長",
    "handling": "accept",
    "page": "https://www.city.yokote.lg.jp/shisei/1001170/1003697.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "秋田県/湯沢市",
    "to": "湯沢市長",
    "handling": "accept",
    "page": "",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "茨城県/結城市",
    "to": "結城市長",
    "handling": "accept",
    "page": "https://www.city.yuki.lg.jp/shisei/kouchou/page000957.html",
    "form": "https://www.city.yuki.lg.jp/mailform.php?code=3"
   },
   {
    "kind": "yobo",
    "id": "栃木県/@",
    "to": "栃木県知事",
    "handling": "accept",
    "page": "https://www.pref.tochigi.lg.jp/c05/pref/kouhou/iken/chijiakusesu.html",
    "form": "https://www.kocho.pref.tochigi.lg.jp/kenminkoe/client"
   },
   {
    "kind": "yobo",
    "id": "群馬県/邑楽郡邑楽町",
    "to": "邑楽郡邑楽町長",
    "handling": "accept",
    "page": "https://www.town.ora.gunma.jp/form/contact/index.html",
    "form": "https://www.town.ora.gunma.jp/form/contact/index.html"
   },
   {
    "kind": "yobo",
    "id": "埼玉県/吉川市",
    "to": "吉川市長",
    "handling": "accept",
    "page": "https://www.city.yoshikawa.saitama.jp/index.cfm/27,4758,180,html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "千葉県/野田市",
    "to": "野田市長",
    "handling": "accept",
    "page": "https://www.city.noda.chiba.jp/shichoshitsu/1010381.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "東京都/世田谷区",
    "to": "世田谷区長",
    "handling": "accept",
    "page": "https://www.city.setagaya.lg.jp/02002/7775.html",
    "form": "https://logoform.jp/form/JqMJ/1885598"
   },
   {
    "kind": "yobo",
    "id": "東京都/中野区",
    "to": "中野区長",
    "handling": "accept",
    "page": "https://www.city.tokyo-nakano.lg.jp/cgi-bin/formmail/formmail.cgi?d=kuminnokoe",
    "form": "https://www.city.tokyo-nakano.lg.jp/cgi-bin/formmail/formmail.cgi?d=kuminnokoe"
   },
   {
    "kind": "yobo",
    "id": "東京都/調布市",
    "to": "調布市長",
    "handling": "accept",
    "page": "https://www.city.chofu.lg.jp/030060/p019032.html",
    "form": "https://www.city.chofu.lg.jp/030060/p019056.html"
   },
   {
    "kind": "yobo",
    "id": "福井県/越前市",
    "to": "越前市長",
    "handling": "accept",
    "page": "https://www.city.echizen.lg.jp/other/shicho/iken/index.html",
    "form": "https://www.city.echizen.lg.jp/other/shicho/iken/index.html"
   },
   {
    "kind": "yobo",
    "id": "静岡県/伊豆の国市",
    "to": "伊豆の国市長",
    "handling": "accept",
    "page": "https://www.city.izunokuni.shizuoka.jp/shiminnokoe.html",
    "form": "https://www.city.izunokuni.shizuoka.jp/nyuryokuform/nyuryokuform/ssl2.html"
   },
   {
    "kind": "yobo",
    "id": "愛知県/清須市",
    "to": "清須市長",
    "handling": "accept",
    "page": "https://www.city.kiyosu.aichi.jp/cgi-bin/form_enq/formmail.cgi?d=goikenbako",
    "form": "https://www.city.kiyosu.aichi.jp/cgi-bin/form_enq/formmail.cgi?d=goikenbako"
   },
   {
    "kind": "yobo",
    "id": "愛知県/みよし市",
    "to": "みよし市長",
    "handling": "accept",
    "page": "https://www.city.aichi-miyoshi.lg.jp/soshiki/shichokoshitsu/hisho/15/11152.html",
    "form": "https://www.city.aichi-miyoshi.lg.jp/cgi-bin/inquiry.php/1?page_no=11152"
   },
   {
    "kind": "yobo",
    "id": "滋賀県/蒲生郡日野町",
    "to": "蒲生郡日野町長",
    "handling": "accept",
    "page": "https://www.town.shiga-hino.lg.jp/mailform/opinion.cgi",
    "form": "https://www.town.shiga-hino.lg.jp/mailform/opinion.cgi"
   },
   {
    "kind": "yobo",
    "id": "大阪府/池田市",
    "to": "池田市長",
    "handling": "accept",
    "page": "https://www.city.ikeda.osaka.jp/shisei_info/comment/goiken/1418446491929.html",
    "form": "https://www.city.ikeda.osaka.jp/cgi-bin/inquiry.php/1"
   },
   {
    "kind": "yobo",
    "id": "大阪府/阪南市",
    "to": "阪南市長",
    "handling": "accept",
    "page": "https://www.city.hannan.lg.jp/cgi-bin/inquiry.php/1?page_no=1",
    "form": "https://www.city.hannan.lg.jp/cgi-bin/inquiry.php/1?page_no=1"
   },
   {
    "kind": "yobo",
    "id": "大阪府/泉南郡田尻町",
    "to": "泉南郡田尻町長",
    "handling": "accept",
    "page": "https://www.town.tajiri.osaka.jp/gyoseijoho/koho_kocho/meyasubako/1564.html",
    "form": "https://www.town.tajiri.osaka.jp/cgi-bin/inquiry.php/1?page_no=1617"
   },
   {
    "kind": "yobo",
    "id": "奈良県/天理市",
    "to": "天理市長",
    "handling": "accept",
    "page": "https://www.city.tenri.nara.jp/cgi-bin/inquiry.php/59",
    "form": "https://www.city.tenri.nara.jp/cgi-bin/inquiry.php/59"
   },
   {
    "kind": "yobo",
    "id": "鳥取県/@",
    "to": "鳥取県知事",
    "handling": "accept",
    "page": "https://www.pref.tottori.lg.jp/koe/",
    "form": "https://apply.e-tumo.jp/pref-tottori-u/offer/offerList_detail?tempSeq=11796"
   },
   {
    "kind": "yobo",
    "id": "香川県/高松市",
    "to": "高松市長",
    "handling": "accept",
    "page": "https://www.city.takamatsu.kagawa.jp/homepage/otoiawase.html",
    "form": "https://www.city.takamatsu.kagawa.jp/udopen/teigen/teigen_uketuke.html"
   },
   {
    "kind": "yobo",
    "id": "福岡県/北九州市",
    "to": "北九州市長",
    "handling": "accept",
    "page": "https://www.city.kitakyushu.lg.jp/contents/924_01292.html",
    "form": "https://kitakyushu-city01.form.kintoneapp.com/public/01-287-1-siminnokoe"
   },
   {
    "kind": "yobo",
    "id": "福岡県/筑紫野市",
    "to": "筑紫野市長",
    "handling": "accept",
    "page": "https://www.city.chikushino.fukuoka.jp/soshiki/2/27177.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "長崎県/雲仙市",
    "to": "雲仙市長",
    "handling": "accept",
    "page": "https://www.city.unzen.nagasaki.jp/dynamic/entry/pub/ansform.aspx?c_id=39&entry_ins=1",
    "form": "https://www.city.unzen.nagasaki.jp/dynamic/entry/pub/ansform.aspx?c_id=39&entry_ins=1"
   },
   {
    "kind": "yobo",
    "id": "大分県/中津市",
    "to": "中津市長",
    "handling": "accept",
    "page": "https://www.city-nakatsu.jp/contact/mayorform/",
    "form": "https://www.city-nakatsu.jp/contact/mayorform/"
   },
   {
    "kind": "yobo",
    "id": "鹿児島県/鹿屋市",
    "to": "鹿屋市長",
    "handling": "accept",
    "page": "https://www.city.kanoya.lg.jp/hisyo/shise/gaiyo/shicho/shiminnokoe.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "沖縄県/宜野湾市",
    "to": "宜野湾市長",
    "handling": "accept",
    "page": "https://www.city.ginowan.lg.jp/site/iken_yobo/3058.html",
    "form": "https://www.city.ginowan.lg.jp/cgi-bin/inquiry.php/161?page_no=3058"
   },
   {
    "kind": "chinjo",
    "id": "福島県/@",
    "to": "福島県議会",
    "handling": "distribute",
    "page": "https://www.pref.fukushima.lg.jp/site/gikai/seigan-tinjyou.html",
    "form": "https://apply.e-tumo.jp/pref-fukushima-u/offer/offerList_detail?tempSeq=937"
   },
   {
    "kind": "chinjo",
    "id": "栃木県/@",
    "to": "栃木県議会",
    "handling": "accept",
    "page": "https://www.pref.tochigi.lg.jp/kengikai/oshirase/seigan/index.html",
    "form": "https://apply.e-tumo.jp/pref-tochigi-u/offer/offerList_detail?tempSeq=7911"
   },
   {
    "kind": "chinjo",
    "id": "群馬県/@",
    "to": "群馬県議会",
    "handling": "distribute",
    "page": "https://www.pref.gunma.jp/site/gikai/25700.html",
    "form": "https://logoform.jp/form/9cfD/1165801"
   },
   {
    "kind": "chinjo",
    "id": "千葉県/銚子市",
    "to": "銚子市議会",
    "handling": "accept",
    "page": "https://www.city.choshi.chiba.jp/gikai/index0187.html",
    "form": "https://myna.go.jp/applications/general-purpose/procedure?applicationCode=006000020122025yj8afyzx-pk7j-mh8j-jpwn-3txfui8ik5rx001"
   },
   {
    "kind": "chinjo",
    "id": "福井県/坂井市",
    "to": "坂井市議会",
    "handling": "review",
    "page": "https://www.city.fukui-sakai.lg.jp/gikai/teirei/seigan-chinjo/index.html",
    "form": "https://logoform.jp/form/vZNt/970725"
   },
   {
    "kind": "chinjo",
    "id": "滋賀県/米原市",
    "to": "米原市議会",
    "handling": "accept",
    "page": "https://www.city.maibara.lg.jp/soshiki/gikai/gikai/seigan/index.html",
    "form": ""
   },
   {
    "kind": "chinjo",
    "id": "山口県/周南市",
    "to": "周南市議会",
    "handling": "distribute",
    "page": "https://www.city.shunan.lg.jp/site/gk/4718.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "青森県/三戸郡三戸町",
    "to": "三戸郡三戸町長",
    "handling": "accept",
    "page": "https://www.town.sannohe.aomori.jp/about/index.html",
    "form": "https://www.town.sannohe.aomori.jp/cgi-bin/inquiry.php/5?page_no=275"
   },
   {
    "kind": "yobo",
    "id": "茨城県/ひたちなか市",
    "to": "ひたちなか市長",
    "handling": "accept",
    "page": "https://www.city.hitachinaka.lg.jp/shisei/koho/1003299.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "埼玉県/入間郡越生町",
    "to": "入間郡越生町長",
    "handling": "accept",
    "page": "https://www.town.ogose.saitama.jp/chousei/1453290415756.html",
    "form": ""
   },
   {
    "kind": "yobo",
    "id": "千葉県/銚子市",
    "to": "銚子市長",
    "handling": "accept",
    "page": "https://www.city.choshi.chiba.jp/shisei/index0397.html",
    "form": "https://www.city.choshi.chiba.jp/form/?f=mayor.html"
   },
   {
    "kind": "yobo",
    "id": "千葉県/袖ケ浦市",
    "to": "袖ケ浦市長",
    "handling": "accept",
    "page": "https://www.city.sodegaura.lg.jp/site/mayor/densi-siminnokoe.html",
    "form": "https://logoform.jp/form/tSXa/106925"
   },
   {
    "kind": "yobo",
    "id": "静岡県/@",
    "to": "静岡県知事",
    "handling": "accept",
    "page": "https://www.pref.shizuoka.jp/kensei/pr/hiroba/index.html",
    "form": "https://apply.e-tumo.jp/pref-shizuoka-u/offer/offerList_detail?tempSeq=18961"
   },
   {
    "kind": "yobo",
    "id": "三重県/津市",
    "to": "津市長",
    "handling": "accept",
    "page": "https://www.info.city.tsu.mie.jp/shisei/kouhou_kouchou_kouhou/1007591/1007595.html",
    "form": "https://logoform.jp/f/o7OJa"
   },
   {
    "kind": "yobo",
    "id": "兵庫県/@",
    "to": "兵庫県知事",
    "handling": "accept",
    "page": "https://web.pref.hyogo.lg.jp/kk04/teianbako/teiannbako-goikennshokai.html",
    "form": "https://web.pref.hyogo.lg.jp/sawayaka/teianbako_goiken.html"
   },
   {
    "kind": "yobo",
    "id": "鳥取県/八頭郡八頭町",
    "to": "八頭郡八頭町長",
    "handling": "accept",
    "page": "https://www.town.yazu.tottori.jp/site/voice/",
    "form": "https://www.town.yazu.tottori.jp/ques/questionnaire.php?openid=2"
   },
   {
    "kind": "yobo",
    "id": "福岡県/@",
    "to": "福岡県知事",
    "handling": "accept",
    "page": "https://www.pref.fukuoka.lg.jp/life/8/72/395/",
    "form": "https://shinsei.pref.fukuoka.lg.jp/SksJuminWeb/EntryForm?id=kXe4dOmF"
   }
  ]
 }
};
