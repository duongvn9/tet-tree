import { Plus_Jakarta_Sans, Patrick_Hand } from 'next/font/google';
import './globals.css';
import { BRAND } from './catalog';
import Music from './components/Music';
import { asset } from '../lib/asset';

const sans = Plus_Jakarta_Sans({ subsets: ['latin', 'vietnamese'], variable: '--font-sans' });
const hand = Patrick_Hand({ weight: '400', subsets: ['latin', 'vietnamese'], variable: '--font-hand' });

export const metadata = {
  title: `${BRAND}: cây mai, cây đào ngày Tết miễn phí`,
  description: 'Tạo cây mai, cây đào ngày Tết, chia sẻ link và nhận lời chúc năm mới từ bạn bè dưới dạng món treo. Mở thư lúc giao thừa.',
  openGraph: { images: [asset('/og/mai.jpg')] }, // the picture shown when a link is pasted in a chat; title and text come from the page
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi" className={`${sans.variable} ${hand.variable}`}>
      <body style={{ '--wbg': `url(${asset('/scenes/wish.webp')})`, '--wbg-wide': `url(${asset('/scenes/wish-wide.webp')})` }}>{children}<Music /></body>
    </html>
  );
}
