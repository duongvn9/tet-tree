'use client';
import { useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import Image from 'next/image';
import { createTree } from '../actions';
import { SCENES, TREE_STYLES } from '../catalog';
import Scene from '../components/Scene';
import TreeArt from '../components/TreeArt';
import WizardHeader from '../components/WizardHeader';
import Arrow from '../components/Arrow';
import { asset } from '../../lib/asset';

const STEPS = [null, 'Bạn tên là gì?', 'Chọn cây của bạn', 'Chọn phông nền'];

function Carousel({ label, index, total, onMove, children }) {
  return (
    <div className="preview-box">
      {children}
      <button type="button" className="icon-btn pager prev" aria-label="Trước" onClick={() => onMove(-1)}><Arrow dir="left" /></button>
      <button type="button" className="icon-btn pager next" aria-label="Sau" onClick={() => onMove(1)}><Arrow /></button>
      <p className="carousel-label">{label} · {index + 1} / {total}</p>
    </div>
  );
}

function SaveButton({ editing }) {
  const { pending } = useFormStatus();
  const label = editing ? 'Lưu thay đổi' : 'Lưu cây của tôi';
  return <button className="btn btn-red btn-block" disabled={pending}>{pending ? 'Đang lưu…' : <>{label} <Arrow /></>}</button>;
}

const indexOr = (i, fallback) => (i >= 0 ? i : fallback);

// Row of picks under the carousel: a small optimized picture and a name each.
function Thumbs({ list, index, onPick, label, rowRef, img, contain }) {
  return (
    <div ref={rowRef} className="thumb-row" role="radiogroup" aria-label={label}>
      {list.map((item, i) => (
        <button key={item.id} type="button" role="radio" aria-checked={i === index} className={i === index ? 'on' : ''} onClick={() => onPick(i)}>
          <Image className={`sw ${contain ? 'contain' : ''}`} src={img(item)} width={80} height={80} alt="" draggable={false} />
          <span>{item.name}</span>
        </button>
      ))}
    </div>
  );
}

// Creates a tree, or edits one when `tree` (its saved fields) and `action` (updateTree bound to its id) are given.
export default function CreateWizard({ initialStyle, initialName = '', tree, action }) {
  const editing = !!tree;
  const [step, setStep] = useState(1);
  const [name, setName] = useState(tree?.name ?? initialName);
  const [styleI, setStyleI] = useState(indexOr(TREE_STYLES.findIndex((s) => s.id === (tree?.style ?? initialStyle)), 0));
  const style = TREE_STYLES[styleI];
  const [sceneI, setSceneI] = useState(indexOr(SCENES.findIndex((s) => s.id === tree?.scene), 0));
  const scene = SCENES[sceneI];
  const cycle = (set, i, len) => (d) => set((i + d + len) % len);
  const thumbRow = useRef(null);
  // Keep the picked thumbnail in view when the carousel arrows move past the visible ones.
  useEffect(() => { thumbRow.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [styleI, sceneI, step]);

  const pick = [null, null,
    { list: TREE_STYLES, index: styleI, set: setStyleI, label: 'Kiểu cây', img: (s) => asset(`/trees/${s.id}.webp`), contain: true },
    { list: SCENES, index: sceneI, set: setSceneI, label: 'Phông nền', img: (s) => asset(`/scenes/${s.id}.webp`) },
  ][step];

  return (
    <form className="wizard" action={action ?? createTree}>
      <WizardHeader title={editing ? 'Sửa cây' : 'Cây mới'} step={step} total={STEPS.length - 1} onBack={step > 1 ? () => setStep(step - 1) : null} closeHref={editing ? `/t/${tree.id}` : '/'} />
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="style" value={style.id} />
      <input type="hidden" name="scene" value={scene.id} />

      <div className="wiz-body wide">
        <h2 className="step-title">{STEPS[step]}</h2>
        {step === 1 && (
          <>
            <p className="muted center-text">Tên sẽ hiện trên cây của bạn.</p>
            <div className="name-field">
              <input
                aria-label="Tên của bạn"
                placeholder="Tên của bạn"
                maxLength={30}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (name.trim()) setStep(2); } }}
                autoFocus
              />
              <span className="counter">{name.length} / 30</span>
            </div>
          </>
        )}
        {pick && (
          <>
            <Carousel label={pick.list[pick.index].name} index={pick.index} total={pick.list.length} onMove={cycle(pick.set, pick.index, pick.list.length)}>
              <Scene scene={scene.id}>
                <TreeArt style={style.id} className="preview-tree" />
              </Scene>
            </Carousel>
            <Thumbs list={pick.list} index={pick.index} onPick={pick.set} label={pick.label} rowRef={thumbRow} img={pick.img} contain={pick.contain} />
          </>
        )}
      </div>

      <div className="wiz-foot">
        {step < STEPS.length - 1 ? (
          <button type="button" className="btn btn-red btn-block" disabled={!name.trim()} onClick={() => setStep(step + 1)}>Tiếp <Arrow /></button>
        ) : (
          <SaveButton editing={editing} />
        )}
      </div>
    </form>
  );
}
