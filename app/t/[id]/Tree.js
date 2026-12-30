'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Scene from '../../components/Scene';
import TreeArt from '../../components/TreeArt';
import Icon from '../../components/Icon';
import Hangers, { hangItems, knotsAround, knotsFor } from '../../components/Hangers';
import Pencil from '../../components/Pencil';
import LinkIcon from '../../components/LinkIcon';
import LinkBox from '../../components/LinkBox';
import Arrow from '../../components/Arrow';
import Countdown from '../../components/Countdown';
import Fireworks from '../../components/Fireworks';
import { anchorsFor, toBox } from '../../components/Blossom3D';
import { hangerIds } from '../../catalog';
import { deleteWish, removeGift, setGift } from '../../actions';

const PER_PAGE = 12;

// 2D: the still front view. Spots facing the viewer, picked farthest-first on screen so one page spreads over the crown.
function flatSlots(spots, reach) {
  const front = spots.map((p) => toBox(p, 0, reach)).filter((p) => p.z > 0);
  const near = front.map(() => Infinity);
  const picked = [];
  let cur = 0;
  while (picked.length < Math.min(PER_PAGE, front.length)) {
    const a = front[cur];
    picked.push(a);
    front.forEach((p, i) => { near[i] = Math.min(near[i], (p.left - a.left) ** 2 + ((p.top - a.top) * 1.33) ** 2); });
    cur = near.indexOf(Math.max(...near));
  }
  return picked;
}

// A phone photo (often 3-12 MB) shrunk in the browser to at most 1200 px, WebP (JPEG where the browser can't make WebP):
// ~100-300 KB, fast to send on mobile data, and the EXIF (place, phone) is dropped.
async function shrinkImage(file, max = 1200) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; // see-through PNGs go on white, as JPEG has no transparency
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  const blob = (type, q) => new Promise((done) => c.toBlob(done, type, q));
  const webp = await blob('image/webp', 0.82);
  return webp?.type === 'image/webp' ? webp : blob('image/jpeg', 0.85);
}

export default function Tree({ tree, giftOn, gift, wishes, isOwner, opensIn, festive, signedIn, initialView, sent }) {
  const router = useRouter();
  const [view, setView] = useState(initialView);
  const [wanted, setPage] = useState(0);
  const [rot, setRot] = useState(0);
  const [open, setOpen] = useState(null);
  const [menu, setMenu] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fireworks, setFireworks] = useState(false);
  const fileRef = useRef(null);
  const [toast, setToast] = useState(sent ? 'Đã treo lời chúc lên cây! 🧧' : '');
  const drag = useRef({ active: false, moved: false, x: 0 });
  const pages = Math.max(1, Math.ceil(wishes.length / PER_PAGE));
  const page = Math.min(wanted, pages - 1); // deleting the only wish on the last page leaves one page fewer
  const shown = view === '2d' ? wishes.slice(page * PER_PAGE, (page + 1) * PER_PAGE) : wishes;
  const wishHref = `/t/${tree.id}/wish`;
  const spots = anchorsFor(tree.style);
  const reach = Math.max(...spots.map(([x, , z]) => Math.hypot(x, z)));
  const hang = hangerIds(tree.hangers);
  const knots = view === '3d' ? knotsAround(spots) : knotsFor(spots); // all round the turning tree, or along its front
  // Wish cards keep out of the room each used hanger takes, from its knot down its length (~0.34) and a card's height above,
  // and as wide as half a hanger (swinging) plus half a card: across the screen in the flat view, all round in 3D. The same
  // spots in both views, so the cards don't jump when switching.
  const clear = (p, k, flat) => !k || p[1] > k[1] + 0.1 || p[1] < k[1] - 0.38 || (flat ? p[2] <= 0 || Math.abs(p[0] - k[0]) > 0.15 : Math.hypot(p[0] - k[0], p[2] - k[2]) > 0.17);
  const flatKnots = knotsFor(spots).filter((k, i) => hang[i]);
  const roundKnots = knotsAround(spots).filter((k, i) => hang[i]);
  const free = spots.filter((p) => flatKnots.every((k) => clear(p, k, true)) && roundKnots.every((k) => clear(p, k, false)));
  const slots = flatSlots(free, reach);

  useEffect(() => {
    if (sent) history.replaceState(null, '', location.pathname + location.search.replace(/[?&]sent=1/, ''));
  }, [sent]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && (setOpen(null), setMenu(false), setGiftOpen(false));
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Giao thừa while the page is open: fetch it again at 00:00, no reload needed. The owner gets the letters, everyone `festive`.
  // Timers longer than ~24.8 days overflow, and nobody keeps a tab open that long.
  useEffect(() => {
    if (opensIn == null || opensIn > 2 ** 31 - 1) return;
    const t = setTimeout(() => {
      setOpen(null);
      router.refresh();
      setToast(isOwner ? 'Giao thừa rồi! Thư đã mở, đọc ngay nhé 🎆' : 'Chúc mừng năm mới! 🎆');
    }, opensIn + 500); // a hair after midnight; if the server still says no, it sends a new opensIn and this runs again
    return () => clearTimeout(t);
  }, [opensIn, isOwner, router]);

  // Fireworks at 00:00, or on the first visit after it: once per tree on each device.
  useEffect(() => {
    const seen = `fireworks-${tree.id}`;
    if (!festive || localStorage.getItem(seen) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    localStorage.setItem(seen, '1');
    setFireworks(true);
  }, [festive, tree.id]);

  // Slow auto-turn in 3D, paused while dragging.
  useEffect(() => {
    if (view !== '3d' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf;
    let last = performance.now();
    const tick = (t) => {
      if (!drag.current.active) setRot((r) => r + (t - last) * 0.00025);
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [view]);

  const onPointerDown = (e) => {
    drag.current.moved = false; // a 3D drag must not swallow later 2D clicks
    if (view !== '3d') return;
    drag.current = { active: true, moved: false, x: e.clientX, total: 0 };
    const move = (ev) => {
      const dx = ev.clientX - drag.current.x;
      drag.current.x = ev.clientX;
      drag.current.total += Math.abs(dx);
      if (drag.current.total > 6) drag.current.moved = true;
      setRot((r) => r + dx * 0.012);
    };
    const up = () => {
      drag.current.active = false;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };

  const switchView = (v) => {
    setView(v);
    setPage(0);
    history.replaceState(null, '', v === '2d' ? '?view=2d' : location.pathname);
  };

  const giftUrl = `/t/${tree.id}/lixi?v=${gift}`;
  const uploadGift = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // picking the same file again still fires onChange
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('photo', await shrinkImage(file));
      const res = await setGift(tree.id, fd);
      setToast(res?.error ?? 'Đã treo ảnh lì xì lên cây! 🧧');
      if (res?.ok) setGiftOpen(false);
    } catch {
      setToast('Không đọc được ảnh này, thử ảnh JPG hoặc PNG nhé.');
    } finally {
      setUploading(false);
    }
  };
  const dropGift = async () => {
    setGiftOpen(false);
    await removeGift(tree.id);
    setToast('Đã gỡ ảnh lì xì.');
  };

  const dropWish = async () => {
    if (!confirm(`Xóa lời chúc của ${open.author}? Xóa rồi không lấy lại được.`)) return;
    const res = await deleteWish(tree.id, open.id).catch(() => null);
    setOpen(null);
    setToast(res?.ok ? 'Đã xóa lời chúc.' : 'Chưa xóa được, thử lại nhé.');
  };

  const link = () => `${location.origin}/t/${tree.id}`;
  const shareLink = async () => {
    setMenu(false);
    try {
      await navigator.clipboard.writeText(link());
      setToast('Đã copy link! Gửi cho bạn bè nhé 💌');
    } catch {
      setLinkOpen(true);
    }
  };
  // Phones: straight to the phone's own list of apps (Zalo, Messenger…). Computers, and apps without that list: copy.
  const invite = async () => {
    if (!navigator.share || !matchMedia('(pointer: coarse)').matches) return shareLink();
    try {
      await navigator.share({ title: `Cây của ${tree.name}`, url: link() });
    } catch (e) {
      if (e.name !== 'AbortError') shareLink(); // AbortError: they closed the list
    }
  };

  return (
    <div className="tree-page">
      <Scene scene={tree.scene} style={tree.style}>
        <header className="topbar">
          <div className="topbar-l">
            <Link href="/" className="icon-btn glass" aria-label="Trang chủ"><Arrow dir="left" /></Link>
            <div className="owner-pill">
              <span className="avatar" aria-hidden><Icon e="🌸" /></span>
              <span className="nm">{tree.name}</span>
              <span className="count" aria-label={`${wishes.length} lời chúc`}>💌 {wishes.length}</span>
            </div>
          </div>
          <div className="menu-wrap">
            <button className="icon-btn" aria-label="Tuỳ chọn" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="12" cy="12" r="9.6667" />
                <path d="M12 17V12.3333C12 11.9652 11.7014 11.6666 11.3333 11.6666H10.3333" />
                <circle cx="12" cy="7.6666" r="1.3333" fill="currentColor" stroke="none" />
              </svg>
            </button>
            {menu && (
              <div className="menu">
                <button onClick={shareLink} className="menu-edit"><LinkIcon /> Copy link chia sẻ</button>
                {isOwner && <Link href={`/t/${tree.id}/edit`} className="menu-edit"><Pencil /> Chỉnh sửa cây</Link>}
                {signedIn &&<Link href="/me">🌸 Cây của tôi</Link>}
                <Link href="/create">✨ Tạo cây mới</Link>
              </div>
            )}
          </div>
        </header>

        <div className="view-toggle" role="group" aria-label="Chế độ xem">
          <button aria-pressed={view === '2d'} onClick={() => switchView('2d')}>2D</button>
          <button aria-pressed={view === '3d'} onClick={() => switchView('3d')}>3D</button>
        </div>

        {opensIn != null && <Countdown ms={opensIn} />}

        <div className={`stage v${view}`} onPointerDown={onPointerDown}>
          <TreeArt style={tree.style} rot={rot} flat={view === '2d'}>
            <Hangers flat={view === '2d'} items={hangItems(hang, knots, view === '3d' ? rot : 0, reach)} />
            {shown.map((w, i) => {
              const p = view === '2d' ? slots[i] : toBox(free[i % free.length], rot, reach);
              return (
                <button
                  key={w.id}
                  className={`orn${view === '3d' && p.z < 0.5 ? ' side' : ''}`}
                  // Behind the trunk (z<-0.15) goes under the tree SVG (z-index 2); front ones stack by depth.
                  style={{ top: `${p.top.toFixed(2)}%`, left: `${p.left.toFixed(2)}%`, zIndex: p.z < -0.15 ? 1 : 3 + Math.round(p.z * 10), '--k': view === '3d' ? (0.7 + 0.3 * ((p.z + 1) / 2)).toFixed(3) : 1 }}
                  tabIndex={p.z < -0.15 ? -1 : 0}
                  onClick={() => !drag.current.moved && setOpen(w)}
                  aria-label={`Lời chúc từ ${w.author}`}
                >
                  <Icon e={w.ornament} className="e" />
                  <span className="lbl">{w.author}</span>
                </button>
              );
            })}
            {giftOn && (gift || isOwner) && (
              <button
                className={`lixi${gift ? '' : ' empty'}${uploading ? ' busy' : ''}`}
                onClick={() => !drag.current.moved && (gift ? setGiftOpen(true) : fileRef.current.click())}
                aria-label={gift ? `Lì xì cho ${tree.name}` : 'Thêm ảnh lì xì'}
                disabled={uploading}
              >
                <span className="lixi-card">
                  {gift ? <img src={giftUrl} alt="" draggable={false} /> : <span className="lixi-plus" aria-hidden>+</span>}
                  <span className="lixi-tag">{uploading ? 'Đang tải…' : gift ? 'Lì xì' : 'Thêm ảnh'}</span>
                </span>
                <Icon e="li-xi-mai" className="lixi-badge" />
              </button>
            )}
          </TreeArt>
        </div>

        {view === '2d' && pages > 1 && (
          <>
            <button className="icon-btn pager prev" aria-label="Trang trước" disabled={page === 0} onClick={() => setPage(page - 1)}><Arrow dir="left" /></button>
            <button className="icon-btn pager next" aria-label="Trang sau" disabled={page === pages - 1} onClick={() => setPage(page + 1)}><Arrow /></button>
          </>
        )}

        <div className="bottom">
          <span className="hint">
            {wishes.length === 0
              ? isOwner ? 'Cây còn trống: gửi link cho bạn bè nhé!' : 'Hãy là người đầu tiên treo lời chúc!'
              : view === '3d' ? 'Kéo để xoay' : `Trang ${page + 1}/${pages}`}
          </span>
          <div className="actions">
            {isOwner ? (
              <button className="btn btn-red" onClick={invite}>Mời bạn bè <LinkIcon /></button>
            ) : (
              <>
                <Link href={wishHref} className="btn btn-red">Gửi lời chúc <Arrow /></Link>
                <Link href="/create" className="btn btn-dark">🌼 Tạo cây</Link>
              </>
            )}
          </div>
        </div>
      </Scene>

      {isOwner && <input ref={fileRef} type="file" accept="image/*" hidden onChange={uploadGift} />}

      {linkOpen && (
        <div className="modal-backdrop" onClick={() => setLinkOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Link của cây" onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn bare close" onClick={() => setLinkOpen(false)} aria-label="Đóng">✕</button>
            <h2>Link của cây</h2>
            <LinkBox url={link()} />
          </div>
        </div>
      )}

      {giftOpen && gift && (
        <div className="modal-backdrop" onClick={() => setGiftOpen(false)}>
          <div className="modal lixi-modal" role="dialog" aria-modal="true" aria-label={`Lì xì cho ${tree.name}`} onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn bare close" onClick={() => setGiftOpen(false)} aria-label="Đóng" autoFocus>✕</button>
            <h2>{isOwner ? 'Ảnh lì xì của bạn' : `Lì xì cho ${tree.name}`} <Icon e="li-xi-mai" className="title-icon" /></h2>
            <img className="lixi-full" src={giftUrl} alt={`Ảnh lì xì của ${tree.name}`} />
            {isOwner ? (
              <div className="lixi-owner">
                <button className="btn btn-dark" onClick={() => fileRef.current.click()} disabled={uploading}>{uploading ? 'Đang tải…' : 'Đổi ảnh'}</button>
                <button className="link-btn" onClick={dropGift}>Gỡ ảnh</button>
              </div>
            ) : (
              <p className="sub">Quét mã hoặc nhấn giữ để lưu ảnh nhé!</p>
            )}
          </div>
        </div>
      )}

      {fireworks && <Fireworks />}

      {toast && <div className="toast" role="status">{toast}</div>}

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={`Lời chúc từ ${open.author}`} onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn bare close" onClick={() => setOpen(null)} aria-label="Đóng" autoFocus>✕</button>
            <Icon e={open.ornament} className="big" />
            <p className="from">Từ {open.author}</p>
            {open.message ? (
              <div className="letter">{open.message}</div>
            ) : (
              <>
                <div className="lock" aria-hidden>🔒</div>
                <h2>{isOwner ? 'Thư sẽ mở lúc giao thừa' : `Chỉ ${tree.name} đọc được`}</h2>
                <p className="sub">{isOwner ? 'Quay lại lúc 00:00 mùng 1 Tết để đọc nhé.' : 'Người viết để thư này ở chế độ riêng tư.'}</p>
              </>
            )}
            {isOwner
              ? <button className="link-btn" onClick={dropWish}>Xóa lời chúc này</button>
              : <Link href={wishHref} className="btn btn-red btn-block">Gửi lời chúc của bạn</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
