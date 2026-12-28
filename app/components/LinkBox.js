// The link itself, already selected, for browsers that refuse to copy. Chat apps often block prompt() as well.
export default function LinkBox({ url }) {
  return (
    <>
      <p>Trình duyệt này không cho copy tự động. Nhấn giữ vào link rồi chọn <b>Sao chép</b> nhé.</p>
      <input className="link-box" readOnly value={url} aria-label="Link" autoFocus onFocus={(e) => e.target.select()} />
    </>
  );
}
