'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parsePage } = require('../scripts/intake/pubcom-egov-open.js');

const blk = (id, title, status, deadline, agency) => `<div class="egovui-link-area-cursor" onClick="document.forms['formDetail'].action='/pcm/detail?CLASSNAME=PCMMSTDETAIL&amp;id=${id}&amp;Mode=0';"><h2 class="egovui-title-finer"><a class="egovui-link">${title}</a></h2><span class="egovui-comment-status egovui-blue egovui-badge">${status}</span><div>受付締切日時</div><div>${deadline}</div><div>所管省庁</div><div>${agency}</div></div>`;

test('e-Gov の一覧ページ：案件番号・題名・状態・締切・所管を読む', () => {
  const list = parsePage(`<html>${blk('290612021', '「ア」について', '募集中', '2027年1月20日23時59分', 'デジタル庁')}${blk('1', 'イ', '結果公示', '2026年1月5日23時59分', '金融庁')}</html>`);
  assert.strictEqual(list.length, 2);
  assert.deepStrictEqual([list[0].id, list[0].title, list[0].status, list[0].deadline, list[0].agency], ['290612021', '「ア」について', '募集中', '2027-01-20', 'デジタル庁']);
  assert.strictEqual(list[1].status, '結果公示');
});

test('e-Gov の一覧ページ：案件がない（エラーの）ページは空', () => {
  assert.deepStrictEqual(parsePage('<html><body>エラー</body></html>'), []);
});
