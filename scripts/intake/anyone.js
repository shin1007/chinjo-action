// 案内ページの文が「誰でも陳情を出せる」と言っているかを読む（intake-nonresident.js --anyone で使う）。
const WORD = /(どなたでも|誰でも|だれでも|住所.{0,10}(を問わ|に関係な|にかかわらず))/g;
// 「市民は誰でも」「町内に住所のある方はだれでも」のように、出せる人が住民に限られている
const RESIDENT = /([市町村区県府道都]民|住民|[市町村区県府道都]内に(住所|在住|お住まい|住ん))(の(皆|みな)?(さん|様|さま|方々?|かた))?(は|なら|であれば|で(ある|あれば)|(の|が)ある(方|人)|、?(どなた|誰|だれ))/;
// 「市民に限らず」「町民だけでなく」などは住民に限らない
const WIDER = /限らず|限りません|だけでなく|のみならず|はもちろん|をはじめ|問わ|以外|でなくても/;

// 「陳情は請願と手続きは同じ」とあれば、請願について書いた文は陳情にも当たる
const SAME = /陳情(書)?(は|も)、?請願(書)?と(手続き(は|も)?、?(まったく|全く)?)?同(じ|様)/;

function anyoneSentence(text) {
  return text.replace(/\s+/g, ' ').split(/(?<=。)/).map((x) => x.trim()).find((s) => {
    if (s.length >= 200 || !/陳情/.test(s)) return false;
    return [...s.matchAll(WORD)].some((m) => {
      const before = s.slice(0, m.index + m[0].length);
      const after = s.slice(m.index + m[0].length);
      if (/^[^陳請提。]{0,20}傍\s?聴/.test(after)) return false; // 傍聴の話
      if (/請願(書)?は、?$/.test(s.slice(0, m.index)) && !SAME.test(text)) return false; // 請願だけの話
      return WIDER.test(before) || !RESIDENT.test(before);
    });
  });
}

module.exports = { WORD, anyoneSentence };
