-- A motion's ranked ballots (index.md, "Ranked ballots"): a motion of two
-- or more options takes a ballot ranking every option and none of these,
-- in place of a stance, and the cast gives its member's stance.

-- A member's ballot on a motion of two or more options, by its receipt:
-- their ranks, each option by its number and none of these, `none`, from
-- 1, as JSON (`{"2": 1, "none": 2, "1": 3}`), in the motion's circle. On
-- a secret motion the ranks are personal, kept as a stance is, and a fold
-- writes them `redacted`, which counts as no ballot cast.
CREATE TABLE motion.ballot (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  receipt bigint PRIMARY KEY,
  motion text NOT NULL REFERENCES motion.motion,
  member text NOT NULL,
  ranks text NOT NULL,
  at date NOT NULL
);

CREATE INDEX ON motion.ballot (motion, member);

CREATE TRIGGER open_for_votes BEFORE INSERT ON motion.ballot
  FOR EACH ROW EXECUTE FUNCTION motion.open_for_votes();

CREATE TRIGGER in_its_circle BEFORE INSERT ON motion.ballot
  FOR EACH ROW EXECUTE FUNCTION motion.in_its_circle();

INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('motion', 'ballot', 'ranks', 'books', 'member', 'motion');

-- Who reads a ballot, as a stance is read: an open motion's, whoever
-- reads its circle; a secret one's, its member alone. A write's
-- transaction and the guards role read every one.
DROP POLICY circle ON motion.ballot;
CREATE POLICY reads ON motion.ballot FOR SELECT TO cella_app
  USING ((SELECT cella.writing()) OR member = cella.reader() OR (NOT motion.secret(motion) AND circle = ANY ((SELECT circle.reads('{motion}'))::text[])));
CREATE POLICY guards ON motion.ballot FOR SELECT TO cella_guards USING (true);
CREATE POLICY writes ON motion.ballot FOR INSERT TO cella_app WITH CHECK (true);

GRANT SELECT, INSERT ON motion.ballot TO cella_app;
GRANT SELECT ON motion.ballot TO cella_guards;

-- The ballots that count on a motion: each member's latest received
-- before its cutoff, from its electorate, but one a fold redacted.
CREATE FUNCTION motion.ballots(ref text) RETURNS SETOF motion.ballot
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT b.*
  FROM motion.ballot b
  JOIN motion.motion d ON d.id = b.motion
  WHERE b.motion = ref
    AND b.receipt < coalesce(d.cutoff, 9223372036854775807)
    AND b.ranks <> 'redacted'
    AND b.member IN (SELECT motion.electorate(ref))
    AND b.receipt = (SELECT max(x.receipt) FROM motion.ballot x
                     WHERE x.motion = b.motion AND x.member = b.member AND x.receipt < coalesce(d.cutoff, 9223372036854775807));
END;

-- What is wrong with a ballot's ranks on a motion, or null: ranks by
-- name, each an option the motion offers or none of these; each a whole
-- number; every option and none of these ranked; each rank from 1 to one
-- more than its options, none given twice. Ranks are compared as
-- numeric, so one past any integer is refused as out of range, never
-- overflows. Each reason says what would fix it, and names no person.
CREATE FUNCTION motion.ballot_flaw(ref text, ranks jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN jsonb_typeof(ranks) IS DISTINCT FROM 'object'
      THEN 'a ballot ranks each option by its number and none of these, as {"1": 1, "none": 2}. Rank every option and none of these.'
    WHEN x.stray IS NOT NULL
      THEN ref || ' offers no option ' || x.stray || '. Rank options 1 to ' || x.n || ' and none of these.'
    WHEN x.whole IS NOT NULL THEN 'the rank ' || x.whole || ' is no whole number. Rank each from 1.'
    WHEN x.missing IS NOT NULL
      THEN ref || '''s ballot ranks every option and none of these. Rank ' || CASE WHEN x.missing = 'none' THEN 'none of these' ELSE 'option ' || x.missing END || '.'
    WHEN x.low < 1 OR x.top > x.n + 1
      THEN 'a ranking of ' || x.n || ' options and none of these ranks from 1 to ' || (x.n + 1) || ', not ' || CASE WHEN x.low < 1 THEN x.low ELSE x.top END || '. Rank each from 1 to ' || (x.n + 1) || '.'
    WHEN x.twice IS NOT NULL THEN 'rank ' || x.twice || ' is given twice. Give each option a rank of its own.'
  END
  FROM (SELECT CASE WHEN jsonb_typeof(ranks) = 'object' THEN ranks ELSE '{}'::jsonb END AS r) g
  CROSS JOIN LATERAL (
    SELECT
      (SELECT k FROM jsonb_object_keys(g.r) k
       WHERE k <> 'none' AND k NOT IN (SELECT o.n::text FROM motion.option o WHERE o.motion = ref) ORDER BY k LIMIT 1) AS stray,
      (SELECT e.value::text FROM jsonb_each(g.r) e WHERE jsonb_typeof(e.value) <> 'number' OR e.value::text !~ '^-?[0-9]+$' ORDER BY e.key LIMIT 1) AS whole,
      (SELECT w FROM (SELECT o.n::text AS w, o.n AS i FROM motion.option o WHERE o.motion = ref UNION ALL SELECT 'none', 2147483647) m
       WHERE NOT g.r ? m.w ORDER BY m.i LIMIT 1) AS missing,
      (SELECT min(e.value::numeric) FROM jsonb_each_text(g.r) e WHERE e.value ~ '^-?[0-9]+$') AS low,
      (SELECT max(e.value::numeric) FROM jsonb_each_text(g.r) e WHERE e.value ~ '^-?[0-9]+$') AS top,
      (SELECT e.value FROM jsonb_each_text(g.r) e WHERE e.value ~ '^-?[0-9]+$' GROUP BY e.value HAVING count(*) > 1 ORDER BY e.value::numeric LIMIT 1) AS twice,
      (SELECT count(*)::integer FROM motion.option o WHERE o.motion = ref) AS n
  ) x;
END;

-- The stance a member's ballot gives: where it ranks some option above
-- none of these, For, or under consent Consent; where it ranks none
-- there, Against, or under consent Abstain, Object from a veto party.
-- So a veto party ranking none of these first vetoes the motion.
CREATE FUNCTION motion.ballot_stance(ref text, member text, ranks jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.above AND d.method = 'consent' THEN 'consent'
    WHEN x.above THEN 'for'
    WHEN d.method <> 'consent' THEN 'against'
    WHEN EXISTS (SELECT FROM motion.roll r WHERE r.motion = ref AND r.member = ballot_stance.member AND r.veto) THEN 'object'
    ELSE 'abstain'
  END
  FROM motion.motion d
  CROSS JOIN LATERAL (
    SELECT EXISTS (
      SELECT FROM jsonb_each_text(ranks) e
      WHERE e.key <> 'none' AND e.value ~ '^[0-9]+$' AND (ranks ->> 'none') ~ '^[0-9]+$'
        AND e.value::numeric < (ranks ->> 'none')::numeric
    ) AS above
  ) x
  WHERE d.id = ref;
END;

-- motion:ballot:cast — the motion is there, open and offers two or more
-- options; the ballot is the actor's own, on its roll with a seat that
-- counts; a secret motion's ballot is logged by its commitment, an open
-- one's as cast; the ballot kept is the one its payload names; and its
-- ranks are a ranking (`motion.ballot_flaw`).
CREATE FUNCTION motion.casts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(x.motion, 'is named') || '. Name a motion the coop holds.'
    WHEN d.closed IS NOT NULL THEN d.id || ' closed on ' || d.closed || '. Cast a ballot on an open motion.'
    WHEN o.n < 2
      THEN d.id || ' offers ' || o.n || CASE WHEN o.n = 1 THEN ' option' ELSE ' options' END || ': a ranked ballot weighs two or more. Give a stance on it.'
    WHEN cella.actor() IS NOT NULL AND x.member IS DISTINCT FROM cella.actor() THEN 'no one casts a ballot for another. Cast your own ballot.'
    WHEN motion.on_roll(payload) IS NOT NULL THEN motion.on_roll(payload)
    WHEN motion.secret(d.id) AND NOT x.committed
      THEN d.id || ' is a secret ballot: its ballot is logged by its commitment alone. Commit to the ranks.'
    WHEN NOT motion.secret(d.id) AND x.committed
      THEN d.id || ' is an open ballot: its ballot is logged as cast. Give the ranks as they are.'
    WHEN b.receipt IS NULL OR b.motion <> d.id OR b.member IS DISTINCT FROM x.member OR b.at <> cella.verdict_date() OR b.circle <> d.circle
      OR (NOT x.committed AND b.ranks::jsonb <> x.ranks)
      THEN d.id || '''s ballot is cast otherwise than its payload names. Name the ballot the write cast.'
    ELSE motion.ballot_flaw(d.id, b.ranks::jsonb)
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'member' AS member, payload -> 'ranks' AS ranks,
               (payload ->> 'receipt')::bigint AS receipt,
               coalesce(jsonb_typeof(payload -> 'ranks') = 'object' AND payload -> 'ranks' ? '$commit', false) AS committed) x
  LEFT JOIN motion.motion d ON d.id = x.motion
  LEFT JOIN LATERAL (SELECT count(*)::integer AS n FROM motion.option o WHERE o.motion = d.id) o ON true
  LEFT JOIN motion.ballot b ON b.receipt = x.receipt;
END;

-- motion:motion:vote — a stance on a motion of two or more options is
-- the stance its member's latest ballot gives, which its cast's effect
-- gives; a latest ballot an erasure redacted is none cast, which casting
-- again gives.
CREATE FUNCTION motion.stands(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.redacted THEN x.motion || ' weighs options, and its member''s latest ballot is redacted. Cast a ballot again to give a stance on it.'
    ELSE x.motion || ' weighs options: a stance on it is its member''s latest ballot''s. Cast a ballot to give it.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'member' AS member, (payload ->> 'receipt')::bigint AS receipt) x
  JOIN motion.motion d ON d.id = x.motion
  LEFT JOIN motion.vote v ON v.receipt = x.receipt
  LEFT JOIN LATERAL (
    SELECT nullif(b.ranks, 'redacted')::jsonb AS ranks, b.ranks = 'redacted' AS redacted
    FROM motion.ballot b WHERE b.motion = x.motion AND b.member = x.member ORDER BY b.receipt DESC LIMIT 1
  ) b ON true
  WHERE (SELECT count(*) FROM motion.option o WHERE o.motion = d.id) > 1
    AND (b.ranks IS NULL OR v.stance IS DISTINCT FROM motion.ballot_stance(x.motion, x.member, b.ranks));
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion:ballot:cast', 'motion.casts(jsonb)', 'motion'),
  ('motion:motion:vote', 'motion.stands(jsonb)', 'motion');

-- A ballot's power is a stance's, `vote`, which the motion's procedure
-- gives the seats on its roll, an agent's bounded by its operator
-- (`motion.operated`); and its stance follows it, by `vote`.
SELECT motion.register_stance('motion:ballot:cast', 'motion');
SELECT cella.lets_follow('motion:ballot:cast', 'motion:motion:vote', 'motion');

-- motion:ballot:cast: the ballot at its receipt on its day, its ranks as
-- their commitment on a secret motion.
CREATE FUNCTION motion.fold_cast(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  INSERT INTO motion.ballot (receipt, motion, member, ranks, at)
  VALUES ((p ->> 'receipt')::bigint, p ->> 'motion', p ->> 'member',
          CASE WHEN p -> 'ranks' ? '$commit'
               THEN cella.commits('motion.ballot.ranks', p ->> 'member', (entry ->> 'n')::bigint, p -> 'ranks')
               ELSE (p -> 'ranks')::text END,
          (entry ->> 'date')::date);
END
$$;

SELECT cella.lets_fold('motion:ballot:cast', 1, 'motion.fold_cast(jsonb)', 'motion');
SELECT cella.lets_version('motion:ballot:cast', 'cast', 1);
