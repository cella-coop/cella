-- account.period's body: its free-form content, a Loro snapshot of core
-- body's blocks, set by each save an editor's browser signs, and always
-- one with a canonical form. Saving it needs `discuss` in its circle,
-- which every seat there holds, and that the saver reads the record.
ALTER TABLE account.period ADD COLUMN body bytea CHECK (body IS NULL OR cella.document_canonical(body) IS NOT NULL);

GRANT UPDATE (body) ON account.period TO cella_app;

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('account:body:save-period', 'discuss', NULL, 'account');

-- account:body:save-period: the owning circle of the period the save names, read from the
-- period itself, never from the save's payload: circle-person's guard
-- judges the saver's power over it, and the guard below each
-- contributor's `discuss`.
CREATE FUNCTION account.owning_period(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM account.period r WHERE r.month = (owning_period.payload ->> 'period');
END;

SELECT circle_person.register_owning('account:body:save-period', 'account.owning_period(jsonb)', 'account');

-- account:body:save-period: every person its entry names as a contributor since the last
-- save holds `discuss` in the record's circle on the verdict date, as
-- core body's session asks of each at every update. Refused, it counts
-- those who do not, never who, and what would let them. A save naming no record there is
-- has no owning circle, so this guard yields no reason on it:
-- circle-person's `empowered` refuses it as concerning no record.
CREATE FUNCTION account.contributed_period(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save names ' || count(*) || CASE count(*) WHEN 1 THEN ' contributor who holds' ELSE ' contributors who hold' END || ' no discuss in ' || account.owning_period(contributed_period.payload)
      || ': a mandate granting it there, or saving without their edits, would allow it'
  FROM jsonb_array_elements_text(coalesce(contributed_period.payload -> 'contributors', '[]')) c
  WHERE NOT circle_person.may(c, 'discuss', NULL, account.owning_period(contributed_period.payload), cella.verdict_date())
  HAVING count(*) > 0;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('account:body:save-period', 'account.contributed_period(jsonb)', 'account');

-- account:body:save-period: the save's snapshot holds the body it replaces. Its `base`,
-- the hash of the saved body the browser merged, empty for none, is
-- `replaced`, the `encode(sha256(body), 'hex')` of the body the record
-- held, which the handler read under the row's lock in the save's own
-- transaction. Refused, it names both and what would let it.
CREATE FUNCTION account.based_period(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save merged the body hashed ' || coalesce(nullif(based_period.payload ->> 'base', ''), 'none')
      || ', but the record held the one hashed ' || coalesce(nullif(based_period.payload ->> 'replaced', ''), 'none')
      || '; merging the saved body into the snapshot and saving again would allow it'
  WHERE coalesce(based_period.payload ->> 'base', '') <> coalesce(based_period.payload ->> 'replaced', '');
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('account:body:save-period', 'account.based_period(jsonb)', 'account');

-- account:body:save-period: the saver reads the period, by the terms
-- its row-level policy reads it by, but for the whole state a write's
-- transaction sees, so that `discuss` in its circle alone saves no body
-- its holder cannot read: a mandate covering its circle for `read`, or
-- for a power that reads the feat. A write's transaction reads as its
-- actor. Refused, it names the circle and what would let them.
CREATE FUNCTION account.legible_period(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'a body''s save is by someone who does not read this period of ' || r.circle
      || '; a mandate there that reads it would allow it'
  FROM account.period r
  WHERE r.month = (legible_period.payload ->> 'period')
    AND (r.circle = ANY ((SELECT circle.reads('{account}'))::text[])) IS NOT TRUE;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('account:body:save-period', 'account.legible_period(jsonb)', 'account');

-- account:body:save-period: the body set to the snapshot its entry carries, in hex,
-- or null where its body is personal and the entry keeps its commitment
-- (`cella.body_folded`).
CREATE FUNCTION account.fold_body_save_period(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE account.period SET body = cella.body_folded('account.period', 'month', fold_body_save_period.entry -> 'payload' ->> 'period', (fold_body_save_period.entry ->> 'n')::bigint, fold_body_save_period.entry -> 'payload' -> 'snapshot')
  WHERE month = (fold_body_save_period.entry -> 'payload' ->> 'period');
END;

SELECT cella.lets_fold('account:body:save-period', 1, 'account.fold_body_save_period(jsonb)', 'account');
