-- A payslip is keyed by its month and its member; named the one way the
-- page already does, `<month>~<member>`, for a body to key on, as every
-- other kind's does on its own text id.
ALTER TABLE payslip.payslip ADD COLUMN id text GENERATED ALWAYS AS (month || '~' || member) STORED UNIQUE;

-- payslip.payslip's body: its free-form content, a Loro snapshot of core
-- body's blocks, set by each save an editor's browser signs, and always
-- one with a canonical form. Saving it needs `discuss` in its circle,
-- which every seat there holds, and that the saver reads the record.
ALTER TABLE payslip.payslip ADD COLUMN body bytea CHECK (body IS NULL OR cella.document_canonical(body) IS NOT NULL);

GRANT UPDATE (body) ON payslip.payslip TO cella_app;

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('payslip:body:save', 'discuss', NULL, 'payslip');

-- payslip:body:save: the owning circle of the payslip the save names, read from the
-- payslip itself, never from the save's payload: circle-person's guard
-- judges the saver's power over it, and the guard below each
-- contributor's `discuss`.
CREATE FUNCTION payslip.owning(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM payslip.payslip r WHERE r.id = (owning.payload ->> 'payslip');
END;

SELECT circle_person.register_owning('payslip:body:save', 'payslip.owning(jsonb)', 'payslip');

-- payslip:body:save: every person its entry names as a contributor since the last
-- save holds `discuss` in the record's circle on the verdict date, as
-- core body's session asks of each at every update. Refused, it counts
-- those who do not, never who, and what would let them. A save naming no record there is
-- has no owning circle, so this guard yields no reason on it:
-- circle-person's `empowered` refuses it as concerning no record.
CREATE FUNCTION payslip.contributed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save names ' || count(*) || CASE count(*) WHEN 1 THEN ' contributor who holds' ELSE ' contributors who hold' END || ' no discuss in ' || payslip.owning(contributed.payload)
      || ': a mandate granting it there, or saving without their edits, would allow it'
  FROM jsonb_array_elements_text(coalesce(contributed.payload -> 'contributors', '[]')) c
  WHERE NOT circle_person.may(c, 'discuss', NULL, payslip.owning(contributed.payload), cella.verdict_date())
  HAVING count(*) > 0;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('payslip:body:save', 'payslip.contributed(jsonb)', 'payslip');

-- payslip:body:save: the save's snapshot holds the body it replaces. Its `base`,
-- the hash of the saved body the browser merged, empty for none, is
-- `replaced`, the `encode(sha256(body), 'hex')` of the body the record
-- held, which the handler read under the row's lock in the save's own
-- transaction. Refused, it names both and what would let it.
CREATE FUNCTION payslip.based(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save merged the body hashed ' || coalesce(nullif(based.payload ->> 'base', ''), 'none')
      || ', but the record held the one hashed ' || coalesce(nullif(based.payload ->> 'replaced', ''), 'none')
      || '; merging the saved body into the snapshot and saving again would allow it'
  WHERE coalesce(based.payload ->> 'base', '') <> coalesce(based.payload ->> 'replaced', '');
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('payslip:body:save', 'payslip.based(jsonb)', 'payslip');

-- payslip:body:save: the saver reads the payslip, by the terms its
-- row-level policy reads it by, but for the whole state a write's
-- transaction sees, so that `discuss` in its circle alone saves no body
-- its holder cannot read: its member, a mandate covering its circle for
-- a power that reads pay, or a power or graft that reaches its
-- member's. A write's transaction reads as its actor. Refused, it counts
-- the circle and what would let them.
CREATE FUNCTION payslip.legible(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save is by someone who does not read this payslip of ' || r.circle
      || '; a mandate there that reads it would allow it'
  FROM payslip.payslip r
  WHERE r.id = (legible.payload ->> 'payslip')
    AND (r.circle = ANY ((SELECT cella.circles('payslip'))::text[]) OR r.member = cella.reader() OR cella.reaches('payslip', r.member)) IS NOT TRUE;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('payslip:body:save', 'payslip.legible(jsonb)', 'payslip');

-- payslip:body:save: the body set to the snapshot its entry carries, in hex,
-- or null where its body is personal and the entry keeps its commitment
-- (`cella.body_folded`).
CREATE FUNCTION payslip.fold_body_save(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE payslip.payslip SET body = cella.body_folded('payslip.payslip', 'id', fold_body_save.entry -> 'payload' ->> 'payslip', (fold_body_save.entry ->> 'n')::bigint, fold_body_save.entry -> 'payload' -> 'snapshot')
  WHERE id = (fold_body_save.entry -> 'payload' ->> 'payslip');
END;

SELECT cella.lets_fold('payslip:body:save', 1, 'payslip.fold_body_save(jsonb)', 'payslip');
