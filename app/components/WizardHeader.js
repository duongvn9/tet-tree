import Link from 'next/link';
import Arrow from './Arrow';

export default function WizardHeader({ title, step, total, onBack, closeHref }) {
  return (
    <>
      <div className="wiz-head">
        {onBack ? (
          <button type="button" className="icon-btn glass" onClick={onBack} aria-label="Quay lại"><Arrow dir="left" /></button>
        ) : (
          <Link href={closeHref} className="icon-btn glass" aria-label="Quay lại"><Arrow dir="left" /></Link>
        )}
        <h1>{title}</h1>
        <Link href={closeHref} className="icon-btn glass" aria-label="Đóng">✕</Link>
      </div>
      {step > 0 && <div className="progress" aria-label={`Bước ${step} trên ${total}`}>
        {Array.from({ length: total }, (_, i) => <i key={i} className={i < step ? 'on' : ''} />)}
        <span>{step} / {total}</span>
      </div>}
    </>
  );
}
