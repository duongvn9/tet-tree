import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isInApp } from '../../lib/inApp.mjs';
import { getSession } from '../../lib/session';
import WizardHeader from '../components/WizardHeader';
import GoogleSignIn from '../components/GoogleSignIn';
import CreateWizard from './CreateWizard';
import { BRAND } from '../catalog';

export const metadata = { title: `Cây mới · ${BRAND}` };

// Owning a tree needs an account (open it as owner on any device); friends write wishes without one.
export default async function CreatePage({ searchParams }) {
  const { style, next: rawNext } = await searchParams;
  // ?next= is a plain sign-in (e.g. the home "Đăng nhập" link): go there afterwards, not into the wizard. Local paths only.
  const next = typeof rawNext === 'string' && /^\/(?![/\\])/.test(rawNext) ? rawNext : undefined;
  const me = await getSession();
  if (me && next) redirect(next);
  if (!me) {
    return (
      <div className="wizard">
        <WizardHeader title={next ? 'Đăng nhập' : 'Cây mới'} step={0} total={4} closeHref="/" />
        <div className="wiz-body sign-in">
          <h2 className="step-title">{next ? 'Đăng nhập để xem cây của bạn' : 'Đăng nhập để tạo cây'}</h2>
          <GoogleSignIn next={next} inApp={isInApp((await headers()).get('user-agent'))} />
        </div>
      </div>
    );
  }
  return <CreateWizard initialStyle={style} initialName={me.name?.slice(0, 30) ?? ''} />;
}
