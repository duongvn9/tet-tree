import assert from 'node:assert/strict';
import test from 'node:test';
import { EMOTES, getEmote } from './emotes.js';

test('danh sách emote có id duy nhất và nội dung hợp lệ', () => {
  assert.equal(EMOTES.emoji.length, 12);
  assert.equal(EMOTES.phrase.length, 8);
  const ids = new Set();
  for (const [kind, entries] of Object.entries(EMOTES)) {
    for (const item of entries) {
      assert.match(item.id, /^[a-z]+(?:-[a-z]+)*$/);
      assert.ok(item.text.trim());
      assert.equal(ids.has(item.id), false);
      ids.add(item.id);
      assert.equal(getEmote(kind, item.id), item);
    }
  }
  assert.equal(getEmote('emoji', 'new-year'), undefined);
  assert.equal(getEmote('emoji', 'unknown'), undefined);
  assert.equal(getEmote('__proto__', 'laugh'), undefined);
});
