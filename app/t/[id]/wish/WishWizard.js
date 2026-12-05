'use client';
import { useActionState, useState } from 'react';
import { addWish } from '../../../actions';
import { ORNAMENTS, PROMPTS } from '../../../catalog';
import TreeArt from '../../../components/TreeArt';
import WizardHeader from '../../../components/WizardHeader';
import Icon from '../../../components/Icon';
import Arrow from '../../../components/Arrow';
import { asset } from '../../../../lib/asset';

export default function WishWizard({ tree }) {
  const [step, setStep] = useState(1);
  const [message, setMessage] = useState('');
  const [author, setAuthor] = useState('');
  const [ornament, setOrnament] = useState(ORNAMENTS[0]);
  const [hide, setHide] = useState(false);
  const [isPublic, setPublic] = useState(false);
  const [state, action, pending] = useActionState(addWish.bind(null, tree.id), null);
  const treeHref = `/t/${tree.id}`;
  const ready = message.trim() && author.trim();

  return (
    <form className="wizard wish-bg" action={action}
      style={{ '--wbg': `url(${asset('/scenes/wish.webp')})`, '--wbg-wide': `url(${asset('/scenes/wish-wide.webp')})` }}>
      <WizardHeader title={`Lời chúc cho ${tree.name}`} step={step} total={3} onBack={step > 1 ? () => setStep(step - 1) : null} closeHref={treeHref} />
      <input type="hidden" name="message" value={message} />
      <input type="hidden" name="author" value={author} />
      <input type="hidden" name="ornament" value={ornament.emoji} />
      {hide && <input type="hidden" name="hide" value="on" />}
      {isPublic && <input type="hidden" name="public" value="on" />}

      <div className="wiz-body">
        {step === 1 && (
          <>
            <p className="label"><Icon e="den-tron" className="label-icon" />Gợi ý viết</p>
            <div className="chips">
              {PROMPTS.map(([icon, label, text]) => (
                <button key={label} type="button" className="chip" onClick={() => setMessage((m) => (m ? `${m}\n${text}` : text))}>
                  <Icon e={icon} className="chip-icon" />{label}
                </button>
              ))}
            </div>
            <div className="paper">
              <Icon e="tem-thu" className="stamp" />
              <p className="dear">Gửi {tree.name},</p>
              <textarea
                aria-label="Lời chúc"
                placeholder="Viết điều gì đó thật ấm áp…"
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                autoFocus
              />
              <div className="from">
                <span>Từ,</span>
                <input aria-label="Tên của bạn" placeholder="Tên của bạn" maxLength={30} value={author} onChange={(e) => setAuthor(e.target.value)}
                  // Enter here would submit the whole form from step 1.
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (ready) setStep(2); } }} />
                <span className="counter">{message.length}/1000</span>
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="orn-preview">
              <TreeArt style={tree.style} flat className="mini">
                <span className="orn static" style={{ top: '55%', left: '50%' }}><Icon e={ornament.emoji} className="e" /></span>
              </TreeArt>
              <Icon e={ornament.emoji} className="orn-big" />
              <strong>{ornament.name}</strong>
              <p className="muted small">Lời chúc của bạn sẽ được treo lên cây bằng món này.</p>
            </div>
            <fieldset className="orn-grid">
              <legend>Chọn món trang trí</legend>
              {ORNAMENTS.map((o) => (
                <label key={o.emoji} title={o.name}>
                  <input type="radio" name="pick" checked={o === ornament} onChange={() => setOrnament(o)} aria-label={o.name} />
                  <span><Icon e={o.emoji} /></span>
                </label>
              ))}
            </fieldset>
          </>
        )}

        {step === 3 && (
          <>
            <span className="to-chip">🌸 Đến cây của {tree.name}</span>
            <div className="paper">
              <Icon e={ornament.emoji} className="stamp big-stamp" />
              <p className="dear">Gửi {tree.name},</p>
              <div className="letter-body">{message}</div>
              <p className="sign">Từ {hide ? 'Ẩn danh' : author}</p>
            </div>
            <label className="toggle-row">
              <span>
                <strong>Ẩn tên của tôi</strong>
                <small>{hide ? 'Sẽ hiện là "Ẩn danh".' : `Ký tên: ${author}.`}</small>
              </span>
              <input type="checkbox" className="switch" checked={hide} onChange={(e) => setHide(e.target.checked)} />
            </label>
            <label className="toggle-row">
              <span>
                <strong>Cho mọi người đọc</strong>
                <small>{isPublic ? 'Ai mở cây cũng đọc được thư này.' : `Chỉ ${tree.name} đọc được, từ giao thừa (00:00 mùng 1 Tết).`}</small>
              </span>
              <input type="checkbox" className="switch" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} />
            </label>
            {state?.error && <p className="error" role="alert">{state.error}</p>}
          </>
        )}
      </div>

      <div className="wiz-foot">
        {/* Distinct keys: reusing one <button> would turn it into submit mid-click and send from step 2. */}
        {step < 3 ? (
          <button key="next" type="button" className="btn btn-red btn-block" disabled={!ready} onClick={() => setStep(step + 1)}>
            {step === 1 ? 'Chọn món trang trí' : 'Xem trước'} <Arrow />
          </button>
        ) : (
          <button key="send" className="btn btn-red btn-block" disabled={pending}>{pending ? 'Đang treo…' : <>Gửi lời chúc <Arrow /></>}</button>
        )}
      </div>
    </form>
  );
}
