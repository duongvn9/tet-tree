import Link from 'next/link';
import { BRAND, TREE_STYLES } from './catalog';
import Scene from './components/Scene';
import TreeArt from './components/TreeArt';
import Icon from './components/Icon';
import Arrow from './components/Arrow';
import ChibiPet from './components/ChibiPet';
import { getSession } from '../lib/session';

// Sample ornaments [emoji, top %, left %] placed on the mai crown.
const SAMPLE = [['li-xi-mai', 40, 32], ['den-tron', 30, 58], ['福', 52, 46], ['thoi-vang', 46, 68]];

export default async function Home() {
  const me = await getSession();
  return (
    <div className="home">
      <header className="home-head">
        <Link href="/" className="brand"><Icon e="🌸" className="brand-icon" /> <span>{BRAND}</span></Link>
        <Link href={me ? '/me' : '/create?next=/me'} className="head-link">
          {me?.picture && <img src={me.picture} alt="" className="me-avatar sm" referrerPolicy="no-referrer" />}
          {me ? 'Cây của tôi' : 'Đăng nhập'}
        </Link>
      </header>
      <section className="hero">
        <span className="badge">✦ Cây lời chúc · Mở thư lúc giao thừa</span>
        <h1>Tạo cây mai, cây đào ngày Tết miễn phí</h1>
        <p className="lead">Chọn cây mai hay cây đào của bạn, chia sẻ link và nhận lời chúc năm mới từ bạn bè dưới dạng món treo. Mở thư lúc giao thừa.</p>
        <div className="hero-preview">
          <Scene scene="spring" style="mai">
            <TreeArt style="mai" flat sizes="(max-width: 660px) 46vw, 284px" className="preview-tree">
              {SAMPLE.map(([e, top, left]) => (
                <span key={e} className="orn static" style={{ top: `${top}%`, left: `${left}%` }}><Icon e={e} className="e" /></span>
              ))}
            </TreeArt>
          </Scene>
        </div>
        <nav className="style-pills" aria-label="Chọn kiểu cây">
          {TREE_STYLES.map((s) => (
            <Link key={s.id} href={`/create?style=${s.id}`}>
              <i style={{ background: s.light }} />
              {s.name}
            </Link>
          ))}
        </nav>
        <Link href="/create" className="btn btn-red">Tạo cây của tôi <Arrow /></Link>
      </section>
      <section className="how">
        <h2>Cách hoạt động</h2>
        <ol>
          <li><b>1</b> Tạo cây: đặt tên, chọn cây mai hay đào và phông nền.</li>
          <li><b>2</b> Gửi link cho bạn bè qua Messenger, Zalo, Instagram…</li>
          <li><b>3</b> Bạn bè viết lời chúc và treo một món lên cây: bao lì xì, đèn lồng, quả quýt…</li>
          <li><b>4</b> Giao thừa, mở cây và đọc tất cả lời chúc riêng tư.</li>
        </ol>
      </section>
      <footer className="credits">
        Icon: <a href="https://github.com/microsoft/fluentui-emoji">Microsoft Fluent Emoji</a> (MIT).
      </footer>
      <ChibiPet />
    </div>
  );
}
