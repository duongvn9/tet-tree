import Link from 'next/link';

// Any address that leads nowhere: a link cut short on its way through a chat, or a tree that is gone.
export default function NotFound() {
  return (
    <div className="wizard">
      <div className="wiz-body sign-in">
        <h1 className="step-title">Không tìm thấy trang này</h1>
        <p className="muted center-text">Link có thể bị thiếu chữ, hoặc cây này không còn nữa. Bạn nhờ người gửi gửi lại link nhé.</p>
        <Link href="/create" className="btn btn-red btn-block">Tạo cây của bạn</Link>
        <Link href="/" className="btn btn-dark btn-block">Về trang chủ</Link>
      </div>
    </div>
  );
}
