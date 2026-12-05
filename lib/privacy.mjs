// Private wishes unlock for the tree owner at 00:00 on mùng 1 Tết, Vietnam time (UTC+7).
// Mùng 1 Tết by the Vietnamese calendar (2030 is a day earlier than China's).
// shortcut: dates end at 2030; add the following years before then.
export const TET = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-02'].map((d) => new Date(`${d}T00:00:00+07:00`));
// A tree belongs to the first Tết after (created − 60 days), so one made in the weeks after Tết opens at once.
const GRACE = 60 * 864e5;
const NEVER = new Date(8.64e15); // past the table: keep letters closed rather than open them early

export const opensAt = (createdAt) => TET.find((t) => t > new Date(createdAt).getTime() - GRACE) ?? NEVER;

export const canRead = (wish, isOwner, createdAt, now = new Date()) =>
  wish.is_public || (isOwner && now >= opensAt(createdAt));
