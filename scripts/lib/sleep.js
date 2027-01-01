// 待つだけの共通関数（scripts/data・scripts/intake の7か所にあった同じ定義を1つにした）
module.exports = { sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };
