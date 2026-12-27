-- A motion is taken by open or secret ballot, fixed as it is proposed:
-- its procedure's, unless the proposal names the other. The built-in
-- procedures are open; election is a majority by secret ballot.
ALTER TABLE motion.procedure
  ADD COLUMN ballot text NOT NULL DEFAULT 'open' CHECK (ballot IN ('open', 'secret'));

INSERT INTO motion.procedure (id, label, method, ballot) VALUES ('election', 'Election', 'majority', 'secret');

ALTER TABLE motion.motion
  ADD COLUMN ballot text NOT NULL DEFAULT 'open' CHECK (ballot IN ('open', 'secret'));

-- Whether a motion is taken by secret ballot.
CREATE FUNCTION motion.secret(ref text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce((SELECT d.ballot = 'secret' FROM motion.motion d WHERE d.id = ref), false);
END;

-- A stance is personal data of its member, kept as the books are: on a
-- secret ballot the vote logs it by its commitment, and the vault keeps
-- it under the member's key. The sweep redacts it once its clock runs out
-- after the member's erasure, so the marker is a stance too, one that
-- counts as none given.
INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('motion', 'vote', 'stance', 'books', 'member', 'motion');

-- A motion's title, its text and its options' are its proposer's own
-- words, and a message's text its member's: personal data of class `profile`, as a
-- person's name is. The log commits to each and the vault keeps it, and
-- erasing their writer redacts it.
INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('motion', 'motion', 'title', 'profile', 'proposer', 'motion'),
  ('motion', 'motion', 'body', 'profile', 'proposer', 'motion'),
  ('motion', 'option', 'text', 'profile', 'proposer', 'motion'),
  ('motion', 'message', 'body', 'profile', 'member', 'motion');

-- As before, but for the notary's redaction (`cella.redacting()`), the one
-- change a closed motion takes: erasing its proposer redacts its title
-- and its text, and nothing else of it. Every other change to a closed
-- motion is refused, during a redaction too.
CREATE OR REPLACE FUNCTION motion.stays_closed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.closed IS NOT NULL
    AND NOT (cella.redacting() AND to_jsonb(NEW) - 'title' - 'body' = to_jsonb(OLD) - 'title' - 'body') THEN
    RAISE EXCEPTION '% closed on %', OLD.id, OLD.closed
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

ALTER TABLE motion.vote
  DROP CONSTRAINT vote_stance_check,
  ADD CONSTRAINT vote_stance_check CHECK (stance IN ('for', 'against', 'abstain', 'consent', 'object', 'redacted'));

-- Who reads a stance: an open ballot's, whoever reads the motion's circle,
-- as core's row-level policy, which this one replaces, would; a secret ballot's,
-- its member alone, under no power. A write's transaction and the guards
-- role read every stance.
ALTER TABLE motion.vote ENABLE ROW LEVEL SECURITY;

DROP POLICY circle ON motion.vote;
CREATE POLICY reads ON motion.vote FOR SELECT TO cella_app
  USING ((SELECT cella.writing()) OR member = cella.reader() OR (NOT motion.secret(motion) AND circle = ANY ((SELECT circle.reads('{motion}'))::text[])));
CREATE POLICY guards ON motion.vote FOR SELECT TO cella_guards USING (true);
CREATE POLICY writes ON motion.vote FOR INSERT TO cella_app WITH CHECK (true);

-- motion:motion:propose — the motion's ballot is the one the
-- payload names.
CREATE FUNCTION motion.balloted(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NOT NULL AND d.ballot IS DISTINCT FROM p.ballot THEN 'motion ' || coalesce(d.id::text, 'none') || ' is taken by ' || coalesce(d.ballot::text, 'none') || ' ballot, not ' || coalesce(p.ballot::text, 'none') || ' as its payload names. Name the ballot it is taken by.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'ballot' AS ballot) p
  JOIN motion.motion d ON d.id = p.motion;
END;

-- motion:motion:vote — a stance on a secret ballot is logged by its
-- commitment alone, one on an open ballot as given.
CREATE FUNCTION motion.seals(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN motion.secret(p.motion) <> FALSE AND p.committed <> TRUE
      THEN 'motion ' || coalesce(p.motion::text, 'none') || ' is a secret ballot: a stance on it is logged by its commitment alone. Commit to the stance.'
    WHEN motion.secret(p.motion) <> TRUE AND p.committed <> FALSE
      THEN 'motion ' || coalesce(p.motion::text, 'none') || ' is an open ballot: a stance on it is logged as given. Give the stance as it is.'
  END
  FROM (
    SELECT payload ->> 'motion' AS motion,
           coalesce(jsonb_typeof(payload -> 'stance') = 'object' AND payload -> 'stance' ? '$commit', false) AS committed
  ) p;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:motion:propose', 'motion.balloted(jsonb)', 'motion'),
  ('motion:motion:vote', 'motion.seals(jsonb)', 'motion');

-- What the grafts joining motion call, published as its queries
-- (architecture/package.md, "Queries in SQL").
COMMENT ON FUNCTION motion.balloted(jsonb) IS 'query: why a motion''s ballot is not the one its payload names, or null';
COMMENT ON FUNCTION motion.secret(text) IS 'query: whether a motion is taken by secret ballot';
