// Nhân vật trên bàn: đọc sprite sheet nếu đã có, không thì vẽ PLACEHOLDER (khung có nhãn trạng thái) và
// cho nó chuyển động đơn giản. Không tự vẽ nhân vật thay cho ảnh thật.
import { Assets, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { currentFrame, parseSpriteMeta, placeholderPose, spriteUrl } from './animation.js';

const GOLD = 0xe8b23a;
const sheets = new Map(); // `${character}/${state}` -> Promise<{ textures, meta } | null>

// Tải một sprite sheet. Thiếu file hoặc file hỏng -> null, và placeholder sẽ được dùng cho trạng thái đó.
export function loadSheet(character, state) {
  const key = `${character}/${state}`;
  if (!sheets.has(key)) {
    sheets.set(key, (async () => {
      try {
        const res = await fetch(spriteUrl(character, state, 'json'));
        if (!res.ok) return null;
        const meta = parseSpriteMeta(await res.json());
        if (!meta) { console.warn(`Sprite ${key}: JSON không hợp lệ, dùng placeholder`); return null; }
        const base = await Assets.load(spriteUrl(character, state, 'webp'));
        const textures = meta.frames.map((f) => new Texture({ source: base.source, frame: new Rectangle(f.x, f.y, f.w, f.h) }));
        return { textures, meta };
      } catch (e) {
        console.warn(`Sprite ${key}: không tải được, dùng placeholder`, e);
        return null;
      }
    })());
  }
  return sheets.get(key);
}

export class CharacterView {
  constructor(character) {
    this.character = character;
    this.view = new Container();
    this.frameBox = new Graphics();
    this.body = new Container(); // phần chuyển động
    this.clip = new Graphics(); // giữ chuyển động trong khung
    this.body.mask = this.clip;
    this.view.addChild(this.frameBox, this.body, this.clip);
    this.size = 0;
    this.base = 'idle';
    this.transient = null;
    this.shownState = null;
    this.sheet = undefined; // undefined: đang tải; null: không có sprite
    this.sprite = null;
    this.placeholder = null;
  }

  setSize(size) {
    if (size === this.size) return;
    this.size = size;
    // Bo 11 để song song với viền bên ngoài (table.js: cách ra 3, bo 14); viền chỉ vẽ ở đó.
    this.frameBox.clear().roundRect(0, 0, size, size, 11).fill(0x3a0508);
    this.clip.clear().roundRect(0, 0, size, size, 11).fill(0xffffff);
    this.shownState = null; // vẽ lại theo cỡ mới
  }

  setBase(state) { this.base = state; }
  play(state, start) { this.transient = { state, start }; }

  // Gọi mỗi frame từ ticker.
  update(now, reducedMotion) {
    if (!this.size) return;
    const frameCount = this.sheet?.textures.length ?? 4;
    const { state, frame, done } = currentFrame({ base: this.base, transient: this.transient, now, frameCount, reducedMotion });
    if (done) this.transient = null;
    if (state !== this.shownState) this.switchTo(state);
    if (this.sheet) {
      this.sprite.texture = this.sheet.textures[frame % this.sheet.textures.length];
    } else if (this.placeholder) {
      const pose = reducedMotion ? placeholderPose('none', 0) : placeholderPose(state, frame);
      const s = this.size;
      this.placeholder.position.set(s / 2 + pose.dx * s, s * 0.9 + pose.dy * s);
      this.placeholder.rotation = pose.rot;
      this.placeholder.scale.set(1, pose.scaleY);
    }
  }

  switchTo(state) {
    this.shownState = state;
    this.sheet = undefined;
    this.body.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.sprite = null; this.placeholder = null;
    this.drawPlaceholder(state);
    loadSheet(this.character, state).then((sheet) => {
      if (this.shownState !== state) return; // đã đổi trạng thái trong lúc tải
      this.sheet = sheet;
      if (!sheet) return;
      this.body.removeChildren().forEach((c) => c.destroy({ children: true }));
      this.placeholder = null;
      // Ô 512x512, chân nằm ở `baseline`: co về khung và đặt chân sát đáy khung.
      const [cw] = sheet.meta.cell;
      const scale = this.size / cw;
      this.sprite = new Sprite(sheet.textures[0]);
      this.sprite.scale.set(scale);
      this.sprite.position.set(0, this.size - sheet.meta.baseline * scale);
      this.body.addChild(this.sprite);
    });
  }

  // PLACEHOLDER: hình khối có nhãn trạng thái + mã nhân vật, neo ở chân để xoay/lắc quanh chân.
  drawPlaceholder(state) {
    const s = this.size;
    const c = new Container();
    const w = s * 0.56; const h = s * 0.72;
    c.addChild(new Graphics().roundRect(-w / 2, -h, w, h, 6).fill(0x8a1a1f).stroke({ width: 1, color: GOLD }));
    const label = new Text({ text: state, style: { fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif', fontSize: Math.max(9, Math.round(s * 0.2)), fill: GOLD, fontWeight: '700' } });
    label.anchor.set(0.5); label.position.set(0, -h * 0.62);
    const code = new Text({ text: this.character, style: { fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif', fontSize: Math.max(7, Math.round(s * 0.13)), fill: 0xfff6e0 } });
    code.anchor.set(0.5); code.position.set(0, -h * 0.25);
    if (code.width > w * 1.6) code.visible = false;
    c.addChild(label, code);
    this.placeholder = c;
    this.body.addChild(c);
  }

  destroy() { this.view.destroy({ children: true }); }
}
