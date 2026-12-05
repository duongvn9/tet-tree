// The New Year email sent to every user at giao thừa: one picture (JPEG, which every mail app shows).

// The lunar year's name, e.g. 2027 → 'Đinh Mùi'.
export const canChi = (y) => `${['Canh', 'Tân', 'Nhâm', 'Quý', 'Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ'][y % 10]} ${['Thân', 'Dậu', 'Tuất', 'Hợi', 'Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi'][y % 12]}`;

export const newYearSubject = (year) => `Chúc mừng năm mới ${canChi(year)} ${year}! Thư trên cây của bạn đã mở`;

// The card itself, a full page with nothing around it, to be rendered once into public/mail/newyear-<year>.jpg
// (scripts/render-newyear.mjs). The same for everyone, so the email is one picture that looks alike in every mail app.
export function newYearCard({ year, site }) {
  const gold = '#f3cf7d';
  const img = (f) => `<img src="${site}/mail/${f}" alt="" height="64" style="height:64px;width:auto;border:0;display:inline-block;margin:0 6px;vertical-align:bottom">`;
  const p = (text, gap = 14) => `<p style="margin:0 0 ${gap}px;font-size:17px;line-height:1.65">${text}</p>`;
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><title>${newYearSubject(year)}</title></head>
<body style="margin:0;padding:0;background:#000">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0"
    style="width:600px;background:#6d1714 url('${site}/mail/tet-bg.jpg') center top / cover no-repeat;font-family:'Segoe UI',Helvetica,Arial,sans-serif;color:#fbe7bd">
    <tr><td align="center" style="padding:120px 40px 0">
      <div style="font-size:13px;letter-spacing:3px;text-transform:uppercase;color:${gold}">Cây Lời Chúc Tết</div>
      <div style="padding:26px 0 8px">${img('den-tron.png')}${img('li-xi-mai.png')}${img('den-tron.png')}</div>
      <h1 style="margin:0;font-family:'Times New Roman',Times,serif;font-size:42px;line-height:1.15;font-weight:700;color:${gold};text-shadow:0 2px 0 #5a0d0f">Chúc Mừng<br>Năm Mới</h1>
      <div style="margin:10px 0 0;font-family:'Times New Roman',Times,serif;font-style:italic;font-size:20px;color:#fbe7bd">Xuân ${canChi(year)} ${year}</div>
      <div style="width:64px;height:2px;margin:26px auto;background:${gold};line-height:2px;font-size:0">&nbsp;</div>
    </td></tr>
    <tr><td style="padding:0 48px">
      ${p(`Giao thừa đã điểm, Xuân ${canChi(year)} đã về! Cây Lời Chúc Tết xin gửi tới bạn và gia đình lời chúc mừng năm mới an khang, thịnh vượng.`)}
      ${p('Chúc bạn một năm mới dồi dào sức khoẻ, công việc thuận buồm xuôi gió, sự nghiệp thăng tiến, tài lộc đầy nhà. Chúc gia đình bạn luôn ấm êm, hạnh phúc, mọi dự định đều thành công như ý.', 0)}
    </td></tr>
    <tr><td align="center" style="padding:40px 40px 0">
      <p style="margin:30px 0 0;font-family:'Times New Roman',Times,serif;font-style:italic;font-size:17px;line-height:1.6;color:#fbe7bd">Thân ái,<br>Cây Lời Chúc Tết</p>
      <div style="padding:22px 0 44px">${img('bong-mai.png')}${img('bong-dao.png')}</div>
    </td></tr>
  </table>
</body></html>`;
}

// The email: just the rendered card, linked to the site. The alt text carries the wishes for mail apps that hold back pictures.
export function newYearHtml({ year, site }) {
  const alt = `Chúc mừng năm mới! Xuân ${canChi(year)} ${year}. Chúc bạn và gia đình an khang, thịnh vượng, dồi dào sức khoẻ, sự nghiệp thăng tiến. Cây Lời Chúc Tết`;
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${newYearSubject(year)}</title></head>
<body style="margin:0;padding:0;background:#2a0b0c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#2a0b0c" style="background:#2a0b0c"><tr><td align="center" style="padding:24px 12px">
  <a href="${site}" style="text-decoration:none"><img src="${site}/mail/newyear-${year}.jpg" width="600" alt="${alt}"
    style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:24px;color:#f3cf7d;font-family:'Times New Roman',Times,serif;font-size:18px"></a>
</td></tr></table>
</body></html>`;
}
