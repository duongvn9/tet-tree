// Pages opened from a chat run in that app's own small browser, where Google refuses to sign people in.
export const isInApp = (userAgent) => /FBAN|FBAV|FB_IAB|Instagram|Zalo|TikTok|musical_ly|Bytedance|\bLine\/|; wv\)/i.test(userAgent ?? '');
