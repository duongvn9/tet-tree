-- Safe to re-run: every statement is idempotent.
CREATE TABLE IF NOT EXISTS users (
  uid           TEXT PRIMARY KEY,          -- Firebase Auth uid (Google sign-in)
  email         TEXT,
  name          TEXT,
  picture       TEXT,
  notify_wishes BOOLEAN NOT NULL DEFAULT true, -- email the owner about new wishes (they can turn it off)
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS trees (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  style       TEXT NOT NULL DEFAULT 'mai',
  topper      TEXT NOT NULL DEFAULT 'lam',   -- the pot (catalog POTS)
  scene       TEXT NOT NULL DEFAULT 'spring',
  owner_uid   TEXT REFERENCES users(uid) ON DELETE SET NULL,
  notified_at TIMESTAMPTZ,                   -- last new-wish email, at most one an hour
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trees_owner_uid_idx ON trees(owner_uid);
CREATE TABLE IF NOT EXISTS wishes (
  id         SERIAL PRIMARY KEY,
  tree_id    TEXT NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
  author     TEXT NOT NULL,
  message    TEXT NOT NULL,
  ornament   TEXT NOT NULL,
  is_public  BOOLEAN NOT NULL DEFAULT false,
  notified   BOOLEAN NOT NULL DEFAULT false, -- included in an owner email yet
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wishes_tree_id_idx ON wishes(tree_id);
-- Keyed hash of the sender's IP address (lib/session.js senderId), only to cap how many wishes one network sends in a row.
ALTER TABLE wishes ADD COLUMN IF NOT EXISTS sender TEXT;
CREATE INDEX IF NOT EXISTS wishes_sender_idx ON wishes(sender, created_at);
-- The owner's lì xì photo (usually a bank QR), shrunk in the browser to ~100-300 KB. gift_at doubles as its cache version.
ALTER TABLE trees ADD COLUMN IF NOT EXISTS gift      BYTEA;
ALTER TABLE trees ADD COLUMN IF NOT EXISTS gift_type TEXT;
ALTER TABLE trees ADD COLUMN IF NOT EXISTS gift_at   TIMESTAMPTZ;
-- Owner's switch on "Cây của tôi": off hides the lì xì box (and photo) on all their trees.
ALTER TABLE users ADD COLUMN IF NOT EXISTS show_gift BOOLEAN NOT NULL DEFAULT true;
-- The Tết (its 00:00 mùng 1) whose New Year email is already scheduled for this user, so the daily job never sends it twice.
ALTER TABLE users ADD COLUMN IF NOT EXISTS greeted_for TIMESTAMPTZ;
-- The decorations hanging from the lowest branches: catalog HANGERS ids, one per knot (Hangers.js knotsFor), '' where bare.
ALTER TABLE trees ADD COLUMN IF NOT EXISTS hangers TEXT NOT NULL DEFAULT 'de-phuc,de-tai';
ALTER TABLE trees ALTER COLUMN hangers SET DEFAULT 'de-phuc,de-tai';
-- Before each side was picked on its own, one id named a pair; those never have a comma.
UPDATE trees SET hangers = CASE hangers
    WHEN 'de' THEN 'de-phuc,de-tai' WHEN 'de-phuc' THEN 'de-phuc,de-tai' WHEN 'de-tai' THEN 'de-tai,de-tai'
    WHEN 'doi' THEN 'doi-phuc-loc,doi-an-khang' WHEN 'den' THEN 'den-chuoi,den-chuoi' WHEN 'phao' THEN 'day-phao,day-phao'
    WHEN 'ca' THEN 'ca-chep-trai,ca-chep-phai' WHEN 'lixi' THEN 'chuoi-li-xi,chuoi-li-xi' ELSE ',' END
  WHERE hangers NOT LIKE '%,%';
