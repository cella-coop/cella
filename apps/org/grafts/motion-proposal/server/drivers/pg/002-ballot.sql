-- The voting methods a choice among proposals may be decided by, each
-- with the mark its ballot gives an option: `one` option marked 1, an
-- `approve` of 0 or 1, a `score` or a `grade` from 0 to 5, a `rank`
-- from 1, or quadratic `votes`. A registry: the same in every scope.
CREATE TABLE motion_proposal.method (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z-]*$'),
  label text NOT NULL,
  mark text NOT NULL CHECK (mark IN ('one', 'approve', 'score', 'rank', 'grade', 'votes')),
  n integer NOT NULL UNIQUE CHECK (n > 0)
);

INSERT INTO motion_proposal.method (id, label, mark, n) VALUES
  ('plurality', 'Plurality', 'one', 1),
  ('approval', 'Approval', 'approve', 2),
  ('score', 'Score', 'score', 3),
  ('star', 'STAR', 'score', 4);

COMMENT ON TABLE motion_proposal.method IS 'registry: the voting methods a choice may take, the same in every scope';

-- The voting method a circle's choices proposed on a day are counted by:
-- plurality, until its choice policy says otherwise (`server/drivers/pg/004-choices.sql`).
CREATE FUNCTION motion_proposal.method_on(circle text, day date) RETURNS text
LANGUAGE sql STABLE
RETURN 'plurality';

-- A choice: a motion carrying an action of the `choice` kind, counted by
-- its circle's method on the day it was proposed.
CREATE VIEW motion_proposal.choice WITH (security_invoker = true) AS
SELECT a.motion, m.id AS method, m.mark
FROM motion.actions a
JOIN motion.docket d ON d.id = a.motion
JOIN motion_proposal.method m ON m.id = motion_proposal.method_on(d.circle, d.proposed)
WHERE a.kind = 'choice';

-- The options of a choice: each proposal it weighs, by its id, and
-- keeping things as they are, `keep`.
CREATE VIEW motion_proposal.option WITH (security_invoker = true) AS
SELECT c.motion, w.proposal AS option, w.revision
FROM motion_proposal.choice c JOIN motion_proposal.considered w ON w.motion = c.motion
UNION ALL
SELECT c.motion, 'keep', NULL::integer FROM motion_proposal.choice c;

-- A member's ballot on a choice, by its receipt, their marks for its
-- options by name, `{"p-7": 1}`, in the motion's circle. On a secret
-- choice the marks are personal, kept as a stance is, and a fold writes
-- them `redacted`, which counts as no ballot cast.
CREATE TABLE motion_proposal.ballot (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  receipt bigint PRIMARY KEY,
  motion text NOT NULL,
  member text NOT NULL,
  marks text NOT NULL,
  at date NOT NULL
);
COMMENT ON TABLE motion_proposal.ballot IS 'record: a member''s ballot on a choice';

CREATE INDEX ON motion_proposal.ballot (motion, member);

INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('motion_proposal', 'ballot', 'marks', 'books', 'member', 'motion-proposal');

-- Who reads a ballot, as the motion feat's stances are read: an open
-- choice's, whoever reads its circle; a secret one's, its member alone. A
-- write's transaction and the guards role read every one.
DROP POLICY circle ON motion_proposal.ballot;
CREATE POLICY reads ON motion_proposal.ballot FOR SELECT TO cella_app
  USING ((SELECT cella.writing()) OR member = cella.reader() OR (NOT motion.secret(motion) AND circle = ANY ((SELECT circle.reads('{motion}'))::text[])));
CREATE POLICY writes ON motion_proposal.ballot FOR INSERT TO cella_app WITH CHECK (true);

GRANT SELECT ON motion_proposal.method, motion_proposal.choice, motion_proposal.option TO cella_app, cella_guards;
GRANT SELECT, INSERT ON motion_proposal.ballot TO cella_app;
GRANT SELECT ON motion_proposal.ballot TO cella_guards;

-- An option's preference on a ballot, higher preferred: its mark, or 0
-- for one left out; a rank `r` of `n` options reads `n + 1 - r`.
CREATE FUNCTION motion_proposal.value(mark text, n integer, given integer) RETURNS integer
LANGUAGE sql IMMUTABLE
RETURN CASE WHEN mark = 'rank' THEN CASE WHEN given IS NULL THEN 0 ELSE n + 1 - given END ELSE coalesce(given, 0) END;

-- The ballots that count on a choice: each member's latest received
-- before its cutoff, from its electorate, but one a fold redacted.
CREATE FUNCTION motion_proposal.ballots(ref text) RETURNS SETOF motion_proposal.ballot
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT b.*
  FROM motion_proposal.ballot b
  JOIN motion.docket d ON d.id = b.motion
  WHERE b.motion = ref
    AND b.receipt < coalesce(d.cutoff, 9223372036854775807)
    AND b.marks <> 'redacted'
    AND b.member IN (SELECT motion.electorate(ref))
    AND b.receipt = (SELECT max(x.receipt) FROM motion_proposal.ballot x
                     WHERE x.motion = b.motion AND x.member = b.member AND x.receipt < coalesce(d.cutoff, 9223372036854775807));
END;

-- Each counting ballot's preference for each option of a choice.
CREATE FUNCTION motion_proposal.preferences(ref text) RETURNS TABLE (member text, option text, value integer)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT b.member, o.option, motion_proposal.value(c.mark, n.n, (b.marks::jsonb ->> o.option)::integer)
  FROM motion_proposal.ballots(ref) b
  JOIN motion_proposal.choice c ON c.motion = b.motion
  JOIN motion_proposal.option o ON o.motion = b.motion
  CROSS JOIN LATERAL (SELECT count(*)::integer AS n FROM motion_proposal.option x WHERE x.motion = b.motion) n;
END;

-- The stance a member's ballot gives: where it puts some proposal
-- strictly above keeping things as they are, For, or under consent
-- Consent; where it puts none there, Against, or under consent Abstain,
-- Object from a veto party, so the count, not each one preferring things
-- as they are, decides it.
CREATE FUNCTION motion_proposal.stance(ref text, member text, marks jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.above AND d.method = 'consent' THEN 'consent'
    WHEN x.above THEN 'for'
    WHEN d.method <> 'consent' THEN 'against'
    WHEN EXISTS (SELECT FROM motion.rolls r WHERE r.motion = ref AND r.member = stance.member AND r.veto) THEN 'object'
    ELSE 'abstain'
  END
  FROM motion_proposal.choice c
  JOIN motion.docket d ON d.id = c.motion
  CROSS JOIN LATERAL (SELECT count(*)::integer AS n FROM motion_proposal.option x WHERE x.motion = c.motion) n
  CROSS JOIN LATERAL (
    SELECT EXISTS (
      SELECT FROM motion_proposal.option o
      WHERE o.motion = ref AND o.option <> 'keep'
        AND motion_proposal.value(c.mark, n.n, (marks ->> o.option)::integer) > motion_proposal.value(c.mark, n.n, (marks ->> 'keep')::integer)
    ) AS above
  ) x
  WHERE c.motion = ref;
END;

-- What is wrong with a ballot's marks on a choice, or null: an option the
-- choice does not weigh, a mark not a whole number, and then what its
-- method takes. Each reason says what would fix it, and names no person.
CREATE FUNCTION motion_proposal.ballot_flaw(ref text, marks jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN jsonb_typeof(marks) IS DISTINCT FROM 'object' THEN 'a ballot marks options by name, as {"p-7": 1}'
    WHEN x.stray IS NOT NULL
      THEN ref || ' does not weigh ' || x.stray || ': mark ' || x.names
    WHEN x.whole IS NOT NULL THEN 'the mark ' || x.whole || ' is not a whole number'
    WHEN c.mark = 'one' AND (x.marked <> 1 OR x.top <> 1)
      THEN 'a plurality ballot marks one option 1, not ' || x.marked || ': mark the one you choose'
    WHEN c.mark = 'approve' AND (x.low < 0 OR x.top > 1)
      THEN 'an approval ballot marks each option 1 to approve it, or 0'
    WHEN c.mark = 'approve' AND x.marked = 0 THEN 'an approval ballot approves at least one option'
    WHEN c.mark IN ('score', 'grade') AND (x.low < 0 OR x.top > 5)
      THEN 'a ' || c.method || ' ballot gives each option from 0 to 5, not ' || CASE WHEN x.low < 0 THEN x.low ELSE x.top END
    WHEN c.mark = 'rank' AND (x.low < 1 OR x.top > x.n)
      THEN 'a ranking ranks options from 1 to ' || x.n || ', not ' || CASE WHEN x.low < 1 THEN x.low ELSE x.top END
    WHEN c.mark = 'rank' AND x.twice IS NOT NULL THEN 'rank ' || x.twice || ' is given twice: give each option a rank of its own'
    WHEN c.mark = 'rank' AND x.marked = 0 THEN 'a ranking ranks at least one option'
    WHEN c.mark = 'votes' AND x.low < 0 THEN 'quadratic votes are given for an option, 0 or more, not ' || x.low
  END
  FROM motion_proposal.choice c
  CROSS JOIN LATERAL (
    SELECT
      (SELECT k FROM jsonb_object_keys(marks) k WHERE k NOT IN (SELECT o.option FROM motion_proposal.option o WHERE o.motion = ref) ORDER BY k LIMIT 1) AS stray,
      (SELECT string_agg(o.option, ', ' ORDER BY o.option = 'keep', o.option) FROM motion_proposal.option o WHERE o.motion = ref) AS names,
      (SELECT e.value::text FROM jsonb_each(marks) e WHERE jsonb_typeof(e.value) <> 'number' OR e.value::text !~ '^-?[0-9]+$' LIMIT 1) AS whole,
      (SELECT count(*) FROM jsonb_each_text(marks) e WHERE e.value ~ '^-?[0-9]+$' AND e.value::integer <> 0) AS marked,
      (SELECT min(e.value::integer) FROM jsonb_each_text(marks) e WHERE e.value ~ '^-?[0-9]+$') AS low,
      (SELECT max(e.value::integer) FROM jsonb_each_text(marks) e WHERE e.value ~ '^-?[0-9]+$') AS top,
      (SELECT e.value FROM jsonb_each_text(marks) e GROUP BY e.value HAVING count(*) > 1 ORDER BY e.value LIMIT 1) AS twice,
      (SELECT count(*)::integer FROM motion_proposal.option o WHERE o.motion = ref) AS n
  ) x
  WHERE c.motion = ref;
END;

-- How a choice's ballots count by a method that sums its marks:
-- plurality, approval, score and quadratic. One round, each option's
-- total.
CREATE FUNCTION motion_proposal.totals(ref text) RETURNS TABLE (round integer, option text, value numeric)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 1, o.option, coalesce(sum(p.value), 0)::numeric
  FROM motion_proposal.option o
  LEFT JOIN motion_proposal.preferences(ref) p ON p.option = o.option
  WHERE o.motion = ref
  GROUP BY o.option;
END;

-- STAR: the scores totalled, then a runoff of the two highest, each's
-- value the ballots scoring it above the other. Where one leads and
-- several tie for second, the second place is the one of them more
-- ballots score above each other one, head to head. Where a tie still
-- leaves more than two in the runoff's places, the second round holds
-- them all at 0, tied.
CREATE FUNCTION motion_proposal.star(ref text) RETURNS TABLE (round integer, option text, value numeric)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH t AS (SELECT * FROM motion_proposal.totals(ref)),
  r AS (SELECT t.option, rank() OVER (ORDER BY t.value DESC) AS r FROM t),
  p AS (SELECT * FROM motion_proposal.preferences(ref)),
  -- Head to head, the ballots scoring `a` above `b`.
  h AS (SELECT a.option AS a, b.option AS b, count(*) FILTER (WHERE a.value > b.value) AS n
        FROM p a JOIN p b ON b.member = a.member AND b.option <> a.option GROUP BY a.option, b.option),
  s AS (
    SELECT x.option FROM r x
    WHERE x.r = 2 AND (SELECT count(*) FROM r y WHERE y.r = 2) > 1
      AND NOT EXISTS (
        SELECT FROM r y WHERE y.r = 2 AND y.option <> x.option
          AND coalesce((SELECT h.n FROM h WHERE h.a = x.option AND h.b = y.option), 0)
            <= coalesce((SELECT h.n FROM h WHERE h.a = y.option AND h.b = x.option), 0)
      )
  ),
  f AS (SELECT r.option FROM r WHERE r.r = 1 OR (r.r = 2 AND (NOT EXISTS (SELECT FROM s) OR r.option IN (SELECT s.option FROM s))))
  SELECT t.round, t.option, t.value FROM t
  UNION ALL
  SELECT 2, f.option, CASE WHEN (SELECT count(*) FROM f) = 2 THEN (
    SELECT count(*) FROM p a
    JOIN p b ON b.member = a.member AND b.option <> a.option AND b.option IN (SELECT f.option FROM f)
    WHERE a.option = f.option AND a.value > b.value
  ) ELSE 0 END::numeric
  FROM f;
END;

-- A choice's count by its method: its rounds, an option's value in each.
CREATE FUNCTION motion_proposal.rounds(ref text) RETURNS TABLE (round integer, option text, value numeric)
LANGUAGE plpgsql STABLE AS $$
BEGIN
  CASE (SELECT c.method FROM motion_proposal.choice c WHERE c.motion = ref)
    WHEN 'plurality', 'approval', 'score', 'quadratic' THEN RETURN QUERY SELECT * FROM motion_proposal.totals(ref);
    WHEN 'star' THEN RETURN QUERY SELECT * FROM motion_proposal.star(ref);
    WHEN 'instant-runoff' THEN RETURN QUERY SELECT * FROM motion_proposal.runoff(ref);
    WHEN 'schulze' THEN RETURN QUERY SELECT * FROM motion_proposal.schulze(ref);
    WHEN 'majority-judgment' THEN RETURN QUERY SELECT * FROM motion_proposal.judgment(ref);
    ELSE RETURN;
  END CASE;
END
$$;

-- What a choice's count chooses: the options with the highest value in
-- its last round, one alone `chosen`, or several `tied`; none where no
-- ballot counts.
CREATE FUNCTION motion_proposal.outcome(ref text, OUT chosen text, OUT tied text[])
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH r AS (SELECT * FROM motion_proposal.rounds(ref)),
  l AS (SELECT r.option, r.value FROM r WHERE r.round = (SELECT max(y.round) FROM r y)),
  w AS (SELECT l.option FROM l WHERE l.value = (SELECT max(y.value) FROM l y))
  SELECT CASE WHEN count(*) = 1 THEN min(w.option) END,
         CASE WHEN count(*) > 1 THEN array_agg(w.option ORDER BY w.option) END
  FROM w
  WHERE EXISTS (SELECT FROM motion_proposal.ballots(ref));
END;

-- Whether an option of a choice carries, head to head against keeping
-- things as they are, the procedure's share of the ballots preferring
-- one to the other: more for it than against where the procedure names
-- no share, at least `share_num` in every `share_den` where it does.
-- Consent names no share: the option the count chose over keeping things
-- as they are carries.
CREATE FUNCTION motion_proposal.carries(ref text, choice text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.method = 'consent' THEN true
    WHEN p.share_num IS NULL THEN f.n > a.n
    ELSE f.n + a.n > 0 AND f.n * p.share_den >= p.share_num * (f.n + a.n)
  END
  FROM motion.docket d
  JOIN motion.followed p ON p.id = d.procedure
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE x.value > k.value) AS n FROM motion_proposal.preferences(ref) x
    JOIN motion_proposal.preferences(ref) k ON k.member = x.member AND k.option = 'keep' WHERE x.option = carries.choice
  ) f
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE x.value < k.value) AS n FROM motion_proposal.preferences(ref) x
    JOIN motion_proposal.preferences(ref) k ON k.member = x.member AND k.option = 'keep' WHERE x.option = carries.choice
  ) a
  WHERE d.id = ref AND carries.choice <> 'keep';
END;

-- The proposal a choice adopts at its close, at the revision it weighs:
-- the one its count chose alone, where it carries against keeping things
-- as they are; none for a tie or for keeping things as they are.
CREATE FUNCTION motion_proposal.adopted(ref text, OUT proposal text, OUT revision integer)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT o.option, o.revision
  FROM motion_proposal.outcome(ref) x
  JOIN motion_proposal.option o ON o.motion = ref AND o.option = x.chosen
  WHERE x.chosen <> 'keep' AND motion_proposal.carries(ref, x.chosen);
END;

-- Each guard's WHENs are motion-proposal's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and the guards it
-- lists sqlOnly whole; _tests/conformance.test.ts holds them equal.

-- motion:motion:propose, and every action that puts a motion: a motion
-- carries a `choice` or a `proposal` action, never both, and one choice
-- at most, which names no method: its circle's counts it, whatever its
-- procedure.
CREATE FUNCTION motion_proposal.chooses(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN count(*) > 1 THEN d.id || ' carries ' || count(*) || ' choices, and a motion carries one: weigh every proposal on it'
    WHEN EXISTS (SELECT FROM motion.actions a WHERE a.motion = d.id AND a.kind = 'proposal')
      THEN d.id || ' adopts a proposal and chooses among proposals: a choice weighs every proposal, the one it would adopt too'
    WHEN EXISTS (SELECT FROM motion.actions a WHERE a.motion = d.id AND a.kind = 'choice' AND a.args <> '{}')
      THEN 'a choice is counted by its circle''s voting method, ' || min(c.method) || ' in ' || d.circle || ' on ' || d.proposed || ': it names none of its own'
  END
  FROM motion.docket d
  JOIN motion_proposal.choice c ON c.motion = d.id
  WHERE d.id = payload ->> 'motion'
  GROUP BY d.id, d.circle, d.proposed;
END;

-- motion-proposal:ballot:cast: the motion is an open choice weighing two
-- proposals or more; the member is on its roll, the actor, with a seat
-- that counts; a secret choice's ballot is logged by its commitment, an
-- open one's as cast; the ballot is the one its payload names; and its
-- marks are ones its method takes.
CREATE FUNCTION motion_proposal.casts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(x.motion, 'is named')
    WHEN d.closed IS NOT NULL THEN d.id || ' closed on ' || d.closed
    WHEN c.motion IS NULL THEN d.id || ' is no choice among proposals: give a stance on it'
    WHEN (SELECT count(*) FROM motion_proposal.option o WHERE o.motion = d.id) < 3
      THEN d.id || ' weighs ' || ((SELECT count(*) FROM motion_proposal.option o WHERE o.motion = d.id) - 1)
        || ' proposals: a choice weighs two or more, each weighed before its first ballot'
    WHEN cella.actor() IS NOT NULL AND x.member IS DISTINCT FROM cella.actor() THEN motion.own_stance(payload)
    WHEN motion.on_roll(payload) IS NOT NULL THEN motion.on_roll(payload)
    WHEN motion.secret(d.id) = TRUE AND x.committed = FALSE THEN d.id || ' is a secret ballot: its ballot is logged by its commitment alone'
    WHEN motion.secret(d.id) = FALSE AND x.committed = TRUE THEN d.id || ' is an open ballot: its ballot is logged as cast'
    WHEN b.receipt IS NULL OR b.motion <> d.id OR b.member IS DISTINCT FROM x.member OR b.at <> cella.verdict_date() OR b.circle <> d.circle
      THEN d.id || '''s ballot is cast otherwise than its payload names'
    WHEN NOT x.committed AND b.marks::jsonb <> x.marks
      THEN d.id || '''s ballot is cast otherwise than its payload names'
    ELSE motion_proposal.ballot_flaw(d.id, b.marks::jsonb)
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'member' AS member, payload -> 'marks' AS marks,
               (payload ->> 'receipt')::bigint AS receipt,
               coalesce(jsonb_typeof(payload -> 'marks') = 'object' AND payload -> 'marks' ? '$commit', false) AS committed) x
  LEFT JOIN motion.docket d ON d.id = x.motion
  LEFT JOIN motion_proposal.choice c ON c.motion = d.id
  LEFT JOIN motion_proposal.ballot b ON b.receipt = x.receipt;
END;

-- motion:motion:vote: a stance on a choice is the stance its member's
-- latest ballot gives, which its cast's reaction gives; a latest ballot
-- erasure redacted is none cast, which casting again gives.
CREATE FUNCTION motion_proposal.stands(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN b.redacted THEN x.motion || ' is a choice among proposals: its member''s latest ballot is redacted, so cast a ballot again to give a stance on it'
    ELSE x.motion || ' is a choice among proposals: a stance on it is its member''s ballot''s, given as they cast it'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'member' AS member, (payload ->> 'receipt')::bigint AS receipt) x
  JOIN motion_proposal.choice c ON c.motion = x.motion
  LEFT JOIN motion.votes v ON v.receipt = x.receipt
  LEFT JOIN LATERAL (
    SELECT nullif(b.marks, 'redacted')::jsonb AS marks, b.marks = 'redacted' AS redacted
    FROM motion_proposal.ballot b WHERE b.motion = x.motion AND b.member = x.member ORDER BY b.receipt DESC LIMIT 1
  ) b ON true
  WHERE b.marks IS NULL OR v.stance IS DISTINCT FROM motion_proposal.stance(x.motion, x.member, b.marks);
END;

-- proposal:proposal:adopt: the cited motion adopts this proposal at this
-- revision, by its `proposal` action, or, for a choice, as its count
-- chose it alone and it carries against keeping things as they are.
CREATE OR REPLACE FUNCTION motion_proposal.adopts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.id IS NULL THEN 'no motion ' || coalesce(x.motion, 'is cited')
    WHEN k.motion IS NOT NULL AND (a.proposal IS DISTINCT FROM x.proposal OR a.revision IS DISTINCT FROM x.revision)
      THEN m.id || '''s count adopts ' || coalesce(a.proposal || '@' || a.revision, 'no proposal') || ', not '
        || coalesce(x.proposal, 'none') || '@' || coalesce(x.revision::text, 'none')
    WHEN k.motion IS NULL AND c.motion IS NULL THEN m.id || ' does not adopt ' || coalesce(x.proposal, 'a proposal')
    WHEN k.motion IS NULL AND c.revision IS DISTINCT FROM x.revision
      THEN m.id || ' adopts ' || x.proposal || '@' || c.revision || ', not ' || x.proposal || '@' || coalesce(x.revision::text, 'none')
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'proposal' AS proposal, (payload ->> 'revision')::integer AS revision) x
  LEFT JOIN motion.docket m ON m.id = x.motion
  LEFT JOIN motion_proposal.choice k ON k.motion = m.id
  LEFT JOIN LATERAL motion_proposal.adopted(m.id) a ON k.motion IS NOT NULL
  LEFT JOIN motion_proposal.considered c ON c.motion = m.id AND c.proposal = x.proposal AND c.adopts;
END;

SELECT motion.register_ask_guard('motion_proposal.chooses(jsonb)', 'motion-proposal');
INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion-proposal:ballot:cast', 'motion_proposal.casts(jsonb)', 'motion-proposal'),
  ('motion:motion:vote', 'motion_proposal.stands(jsonb)', 'motion-proposal');

-- What a motion may decide among proposals: a choice, naming no method,
-- the New form showing the chosen circle's from what this graft adds to
-- it (`methods`), read only, carried out by the adoption of the one its
-- count chooses; a ballot's power, a stance's; and its stance, which
-- follows.
SELECT motion.register_carries('choice', 'Choose among proposals', '[{"name": "method", "label": "Voting method", "type": "text", "options": "methods", "readonly": true, "help": "Several proposals are decided by the circle''s voting method, which its choice policy sets; one proposal alone is decided by the motion''s procedure, as any motion is."}]', 'proposal:proposal:adopt', 'motion-proposal');
SELECT motion.register_stance('motion-proposal:ballot:cast', 'motion-proposal');
SELECT cella.lets_follow('motion-proposal:ballot:cast', 'motion:motion:vote', 'motion-proposal');

-- motion-proposal:ballot:cast: the ballot at its receipt on its day, its
-- marks as its commitment on a secret choice.
CREATE FUNCTION motion_proposal.fold_cast(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  INSERT INTO motion_proposal.ballot (circle, receipt, motion, member, marks, at)
  SELECT d.circle, (p ->> 'receipt')::bigint, d.id, p ->> 'member',
         CASE WHEN p -> 'marks' ? '$commit'
              THEN cella.commits('motion_proposal.ballot.marks', p ->> 'member', (entry ->> 'n')::bigint, p -> 'marks')
              ELSE (p -> 'marks')::text END,
         (entry ->> 'date')::date
  FROM motion.docket d WHERE d.id = p ->> 'motion';
END
$$;

SELECT cella.lets_fold('motion-proposal:ballot:cast', 1, 'motion_proposal.fold_cast(jsonb)', 'motion-proposal');
