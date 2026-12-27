import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isInApp } from '../lib/inApp.mjs';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko)';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

test('spots the browsers inside chat apps', () => {
  assert.ok(isInApp(`${IPHONE} Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0.0.30.109]`));
  assert.ok(isInApp(`${ANDROID} Version/4.0 Chrome/130.0 Mobile Safari/537.36 Zalo android/24100712 ZaloTheme/light`));
  assert.ok(isInApp(`${IPHONE} Mobile/15E148 Instagram 350.0.0.20.90`));
  assert.ok(isInApp('Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'));
});

test('leaves real browsers alone', () => {
  assert.ok(!isInApp(`${ANDROID} Chrome/130.0.0.0 Mobile Safari/537.36`));
  assert.ok(!isInApp(`${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`));
  assert.ok(!isInApp(null));
});
