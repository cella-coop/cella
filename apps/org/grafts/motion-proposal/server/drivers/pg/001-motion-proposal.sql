CREATE SCHEMA motion_proposal;

-- A proposal a choice weighs among the others: a choice among competing
-- proposals weighs each, at the revision it held, and a simple motion
-- weighs the one it adopts alone. The motion and the proposal are named
-- by their ids, with no foreign key into either feat. A link, no record
-- of its own: it keeps no circle and reads where its motion and its
-- proposal both read, by core's policy ends.
CREATE TABLE motion_proposal.consideration (
  motion text NOT NULL,
  proposal text NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  considered date NOT NULL,
  PRIMARY KEY (motion, proposal)
);
COMMENT ON TABLE motion_proposal.consideration IS 'link: motion = motion.motion.id, proposal = proposal.proposal.id';

CREATE INDEX ON motion_proposal.consideration (proposal);

-- The proposals each choice weighs, each at its revision and on its day,
-- with its motion's circle, to whoever reads the motion and to no one
-- else. It runs as its owner, since the link reads only where its
-- proposal reads too, and a reader of a choice is told every proposal it
-- weighs, which the reads then resolve as them: a proposal of another
-- circle they do not read, by its id alone.
CREATE FUNCTION motion_proposal.considerations()
RETURNS TABLE (motion text, proposal text, revision integer, considered date, circle text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT c.motion, c.proposal, c.revision, c.considered, m.circle
  FROM motion_proposal.consideration c
  JOIN motion.docket m ON m.id = c.motion
  WHERE (SELECT circle.whole()) OR m.circle = ANY ((SELECT circle.reads('{motion}'))::text[]);
END;

REVOKE EXECUTE ON FUNCTION motion_proposal.considerations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION motion_proposal.considerations() TO cella_app, cella_guards;
COMMENT ON FUNCTION motion_proposal.considerations() IS 'audience: shared: which proposals each choice weighs, for whoever reads the motion';

-- Every proposal a motion weighs, at the revision it weighs, in the
-- motion's circle: the one its action of the `proposal` kind adopts,
-- `adopts`, and those a consideration adds to a choice. The action is
-- the motion feat's row, read here, never copied.
CREATE VIEW motion_proposal.considered WITH (security_invoker = true) AS
SELECT a.motion, split_part(a.args ->> 'revision', '@', 1) AS proposal,
       nullif(split_part(a.args ->> 'revision', '@', 2), '')::integer AS revision, true AS adopts,
       m.proposed AS considered, m.circle
FROM motion.actions a JOIN motion.docket m ON m.id = a.motion
WHERE a.kind = 'proposal' AND a.args ->> 'revision' ~ '^p-[0-9]+@[0-9]+$'
UNION ALL
SELECT c.motion, c.proposal, c.revision, false, c.considered, c.circle
FROM motion_proposal.considerations() c;

-- A proposal under consideration: weighed by a motion still open.
CREATE VIEW motion_proposal.weighing WITH (security_invoker = true) AS
SELECT c.proposal, c.motion, c.revision, c.adopts
FROM motion_proposal.considered c JOIN motion.docket m ON m.id = c.motion
WHERE m.closed IS NULL;

-- Why a motion may not weigh a proposal at a revision, or nothing: the
-- revision is no proposal's; the proposal is a draft, adopted or
-- withdrawn; the revision is not its latest; or another open motion
-- weighs it already. Each reason says what would let it.
CREATE FUNCTION motion_proposal.weigh_flaw(motion text, proposal text, revision integer) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.id IS NULL THEN 'no proposal ' || coalesce(weigh_flaw.proposal, 'is named')
    WHEN p.state = 'draft' THEN p.id || ' is a draft: its authors publish it before a motion weighs it'
    WHEN p.state = 'adopted' THEN p.id || ' was adopted by ' || p.motion || ' on ' || p.ended || ': a new proposal takes it further'
    WHEN p.state = 'withdrawn' THEN p.id || ' was withdrawn by its authors on ' || p.ended
    WHEN r.n IS NULL THEN p.id || ' has no revision ' || coalesce(weigh_flaw.revision::text, 'named')
    WHEN l.n <> r.n THEN p.id || '@' || r.n || ' is not ' || p.id || '''s latest revision: weigh ' || l.id
    WHEN w.motion IS NOT NULL
      THEN p.id || ' is under consideration by ' || w.motion || ' until ' || o.deadline || ': weigh it once that motion closes'
  END
  FROM (SELECT 1) one
  LEFT JOIN proposal.filed p ON p.id = weigh_flaw.proposal
  LEFT JOIN proposal.revisions r ON r.proposal = p.id AND r.n = weigh_flaw.revision
  LEFT JOIN proposal.latest l ON l.proposal = p.id
  LEFT JOIN LATERAL (
    SELECT x.motion FROM motion_proposal.weighing x
    WHERE x.proposal = p.id AND x.motion <> weigh_flaw.motion ORDER BY x.motion LIMIT 1
  ) w ON true
  LEFT JOIN motion.docket o ON o.id = w.motion;
END;

-- Each guard's WHENs are motion-proposal's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and the guards it
-- lists sqlOnly whole; _tests/conformance.test.ts holds them equal.

-- motion:motion:propose, and every action that puts a motion: a motion
-- adopts at most one proposal, by one action of the `proposal` kind, and
-- that action names a proposal's latest revision, published, adopted by
-- none and weighed by no other motion still open.
CREATE FUNCTION motion_proposal.asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT CASE
      WHEN count(*) OVER () > 1
        THEN a.motion || ' adopts ' || count(*) OVER () || ' proposals, and a motion adopts at most one: adopt one, or weigh them all as a choice among them'
      WHEN a.args ->> 'revision' IS NULL OR a.args ->> 'revision' !~ '^p-[0-9]+@[0-9]+$'
        THEN 'no proposal revision ' || coalesce(a.args ->> 'revision', 'is named') || ' to adopt: name one as p-3@2'
      ELSE motion_proposal.weigh_flaw(a.motion, split_part(a.args ->> 'revision', '@', 1), split_part(a.args ->> 'revision', '@', 2)::integer)
    END AS r
    FROM motion.actions a
    WHERE a.motion = payload ->> 'motion' AND a.kind = 'proposal'
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

-- motion-proposal:proposal:consider: a person seated in the motion's
-- circle has a choice weigh a proposal, at its latest
-- revision, while it is open and before anyone has given a stance, since
-- what a motion weighs is fixed once its members vote, as its actions
-- are; a simple motion weighs the one proposal it adopts alone; the row
-- is as its payload names it, which names the motion's circle.
CREATE FUNCTION motion_proposal.considers(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.id IS NULL THEN 'no motion ' || coalesce(x.motion, 'is named')
    WHEN m.closed IS NOT NULL THEN m.id || ' closed on ' || m.closed || ': a later motion may weigh ' || coalesce(x.proposal, 'the proposal')
    WHEN EXISTS (SELECT FROM motion.votes v WHERE v.motion = m.id)
      THEN m.id || ' has stances given, so what it weighs is fixed: a new motion may weigh ' || coalesce(x.proposal, 'the proposal')
    WHEN NOT circle_person.sits_in(cella.actor(), m.circle, cella.verdict_date())
      THEN 'a proposal is weighed on a motion of ' || m.circle || ' by someone seated there, and the actor holds no seat there on ' || cella.verdict_date()
    WHEN NOT EXISTS (SELECT FROM motion.actions a WHERE a.motion = m.id AND a.kind = 'choice')
      THEN m.id || CASE WHEN EXISTS (SELECT FROM motion.actions a WHERE a.motion = m.id AND a.kind = 'proposal') THEN ' adopts one proposal and weighs no other' ELSE ' is no choice' END
        || ': weigh several proposals as a choice among them'
    WHEN x.considered IS NULL OR x.considered = '' THEN m.id || ' weighs ' || x.proposal || ' already'
    WHEN (SELECT count(*) FROM motion_proposal.considered w WHERE w.motion = m.id AND w.proposal = x.proposal) > 1
      THEN m.id || ' weighs ' || x.proposal || ' already'
    WHEN motion_proposal.weigh_flaw(m.id, x.proposal, x.revision) IS NOT NULL THEN motion_proposal.weigh_flaw(m.id, x.proposal, x.revision)
    WHEN c.motion IS NULL OR c.revision <> x.revision OR c.considered <> cella.verdict_date() OR c.considered <> x.considered::date
      OR x.circle IS NOT NULL AND m.circle IS DISTINCT FROM x.circle
      THEN m.id || ' weighs ' || x.proposal || ' otherwise than its payload names'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'proposal' AS proposal, (payload ->> 'revision')::integer AS revision,
               payload ->> 'circle' AS circle, payload ->> 'considered' AS considered) x
  LEFT JOIN motion.docket m ON m.id = x.motion
  LEFT JOIN motion_proposal.consideration c ON c.motion = m.id AND c.proposal = x.proposal;
END;

-- proposal:proposal:adopt: the cited motion carries the adoption of this
-- proposal at this revision. That it closed and passed on its roll, and
-- that its circle holds `adopt-proposal`, is the motion feat's guards',
-- attached through `motion.cites`.
CREATE FUNCTION motion_proposal.adopts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.id IS NULL THEN 'no motion ' || coalesce(x.motion, 'is cited')
    WHEN c.motion IS NULL THEN m.id || ' does not adopt ' || coalesce(x.proposal, 'a proposal')
    WHEN c.revision IS DISTINCT FROM x.revision
      THEN m.id || ' adopts ' || x.proposal || '@' || c.revision || ', not ' || x.proposal || '@' || coalesce(x.revision::text, 'none')
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'proposal' AS proposal, (payload ->> 'revision')::integer AS revision) x
  LEFT JOIN motion.docket m ON m.id = x.motion
  LEFT JOIN motion_proposal.considered c ON c.motion = m.id AND c.proposal = x.proposal AND c.adopts;
END;

-- proposal:proposal:withdraw: a proposal an open motion weighs stays
-- until that motion closes, since its members are deciding on it.
CREATE FUNCTION motion_proposal.withdraws(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT w.proposal || ' is under consideration by ' || w.motion || ' until ' || m.deadline
      || ', whose members are deciding on it: withdraw it once that motion closes'
  FROM motion_proposal.weighing w JOIN motion.docket m ON m.id = w.motion
  WHERE w.proposal = payload ->> 'proposal'
  ORDER BY w.motion
  LIMIT 1;
END;

SELECT motion.register_ask_guard('motion_proposal.asks(jsonb)', 'motion-proposal');
INSERT INTO cella.guard (op, fn, owner) VALUES
  ('motion-proposal:proposal:consider', 'motion_proposal.considers(jsonb)', 'motion-proposal'),
  ('proposal:proposal:adopt', 'motion_proposal.adopts(jsonb)', 'motion-proposal'),
  ('proposal:proposal:withdraw', 'motion_proposal.withdraws(jsonb)', 'motion-proposal');

-- What a motion may decide of proposals, registered with the motion feat
-- so its New form offers it: adopting one, at a revision picked from the
-- revisions this graft adds to the form (`options`); and the adoption,
-- which cites the motion, with the power a collective mandate of its
-- circle grants it, followed by the close that carries it.
SELECT motion.register_carries('proposal', 'Adopt a proposal', '[{"name": "revision", "label": "Proposal", "type": "text", "options": "proposals"}]', 'proposal:proposal:adopt', 'motion-proposal');
SELECT motion.register_cite('proposal:proposal:adopt', 'adopt-proposal', 'motion-proposal');
SELECT cella.lets_follow('motion:motion:close', 'proposal:proposal:adopt', 'motion-proposal');

-- Weighing a proposal on a motion needs `propose`, the participant's, in
-- the motion's circle, which the payload names.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('motion-proposal:proposal:consider', 'propose', NULL, 'motion-proposal');

-- Weighing binds the proposal it weighs too, so it needs discuss, the
-- power the proposal feat names over its proposals, over the proposal's
-- circle as well: its owning circle, read through proposal's published
-- query, `proposal.filed`, by the id the payload's `proposal` names, null
-- where there is none. circle-person's guard judges the motion's circle
-- first, then this one.
CREATE FUNCTION motion_proposal.bound(proposal text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.circle FROM proposal.filed p WHERE p.id = bound.proposal;
END;

SELECT circle_person.register_binding('motion-proposal:proposal:consider', 'proposal', 'motion_proposal.bound(text)', 'discuss', 'motion-proposal');

GRANT USAGE ON SCHEMA motion_proposal TO cella_app, cella_guards;
GRANT SELECT, INSERT ON motion_proposal.consideration TO cella_app;
GRANT SELECT ON motion_proposal.consideration, motion_proposal.considered, motion_proposal.weighing TO cella_app, cella_guards;

-- motion-proposal:proposal:consider: the consideration its entry names,
-- on its day.
CREATE FUNCTION motion_proposal.fold_consider(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO motion_proposal.consideration (motion, proposal, revision, considered)
  VALUES (fold_consider.entry -> 'payload' ->> 'motion',
          fold_consider.entry -> 'payload' ->> 'proposal', (fold_consider.entry -> 'payload' ->> 'revision')::integer,
          (fold_consider.entry ->> 'date')::date);
END;

SELECT cella.lets_fold('motion-proposal:proposal:consider', 1, 'motion_proposal.fold_consider(jsonb)', 'motion-proposal');

-- Its record's own feat is an end too (architecture.md, "Permission
-- propagation"): the motion's circle, read from the motion by the id the payload's `motion`
-- names through motion's published query, `motion.docket`, never its table, null
-- where there is none, so circle-person's guard judges propose over the
-- circle the motion is in, and not only over the one the payload names.
CREATE FUNCTION motion_proposal.owning(id text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM motion.docket r WHERE r.id = owning.id;
END;

SELECT circle_person.register_binding('motion-proposal:proposal:consider', 'motion', 'motion_proposal.owning(text)', 'propose', 'motion-proposal');
