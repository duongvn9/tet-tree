import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageType } from '../lib/imageType.mjs';

const pad = (s) => Buffer.concat([Buffer.from(s, 'latin1'), Buffer.alloc(16)]);

test('detects webp, jpeg, png by their bytes', () => {
  assert.equal(imageType(pad('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp');
  assert.equal(imageType(pad('\xff\xd8\xff\xe0')), 'image/jpeg');
  assert.equal(imageType(pad('\x89PNG\r\n\x1a\n')), 'image/png');
});

test('rejects anything else, whatever it is named', () => {
  assert.equal(imageType(pad('<svg onload=alert(1)>')), null);
  assert.equal(imageType(pad('RIFF\0\0\0\0WAVE')), null);
  assert.equal(imageType(Buffer.from('RIFF')), null);
});
