'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Scene from '../../components/Scene';
import TreeArt from '../../components/TreeArt';
import Icon from '../../components/Icon';
import Pencil from '../../components/Pencil';
import LinkIcon from '../../components/LinkIcon';
import Arrow from '../../components/Arrow';
import { anchorsFor } from '../../components/Blossom3D';

const PER_PAGE = 12;
// Hanging spots come from the model (Blossom3D anchorsFor, world units). Three3D frames the 3:4 box as world y 1.175 (top)
// .. -0.075 and x ±0.46875; turning by rot is three.js's rotation.y. z is depth, -1 back .. 1 front.
function toBox([x, y, z], rot, reach) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return { top: ((1.175 - y) / 1.25) * 100, left: 50 + ((x * c + z * s) / 0.9375) * 100, z: (z * c - x * s) / reach };
}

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

export default function Tree({ tree, wishes, isOwner, signedIn, initialView, sent }) {
  const [view, setView] = useState(initialView);
  const [page, setPage] = useState(0);
  const [rot, setRot] = useState(0);
  const [open, setOpen] = useState(null);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState(sent ? 'Đã treo lời chúc lên cây! 🧧' : '');
  const drag = useRef({ active: false, moved: false, x: 0 });
  const pages = Math.max(1, Math.ceil(wishes.length / PER_PAGE));
  const shown = view === '2d' ? wishes.slice(page * PER_PAGE, (page + 1) * PER_PAGE) : wishes;
  const wishHref = `/t/${tree.id}/wish`;
  const [, setBuilt] = useState(null); // re-read the spots once the model is built
  const spots = anchorsFor(tree.style, tree.topper);
  const reach = Math.max(...spots.map(([x, , z]) => Math.hypot(x, z)));
  const slots = flatSlots(spots, reach);

  useEffect(() => {
    if (sent) history.replaceState(null, '', location.pathname + location.search.replace(/[?&]sent=1/, ''));
  }, [sent]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && (setOpen(null), setMenu(false));
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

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

  const copy = async (text, msg) => {
    setMenu(false);
    try {
      await navigator.clipboard.writeText(text);
      setToast(msg);
    } catch {
      prompt('Copy link này:', text);
    }
  };
  const shareLink = () => copy(`${location.origin}/t/${tree.id}`, 'Đã copy link! Gửi cho bạn bè nhé 💌');

  return (
    <div className="tree-page">
      <Scene scene={tree.scene}>
        <header className="topbar">
          <div className="topbar-l">
            <Link href="/" className="icon-btn bare" aria-label="Trang chủ"><Arrow dir="left" /></Link>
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

        <div className={`stage v${view}`} onPointerDown={onPointerDown}>
          <TreeArt style={tree.style} pot={tree.topper} rot={view === '3d' ? rot : 0} onReady={setBuilt}>
            {shown.map((w, i) => {
              const p = view === '2d' ? slots[i] : toBox(spots[i % spots.length], rot, reach);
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
              <button className="btn btn-red" onClick={shareLink}>Mời bạn bè <LinkIcon /></button>
            ) : (
              <>
                <Link href={wishHref} className="btn btn-red">Gửi lời chúc <Arrow /></Link>
                <Link href="/create" className="btn btn-dark">🌼 Tạo cây</Link>
              </>
            )}
          </div>
        </div>
      </Scene>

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
            {!isOwner && <Link href={wishHref} className="btn btn-red btn-block">Gửi lời chúc của bạn</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
