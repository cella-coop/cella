CREATE SCHEMA motion_returns;

-- The motions moving to approve a distribution: one row an action of the
-- `distribution` kind. A draft moved again, after a motion that failed,
-- has a row for each; approving it cites one that passed. Writes stay
-- home: the action is the motion feat's row, which this graft reads
-- rather than copying it, so it keeps no table of it and holds no circle
-- of its own: it reads as its reader, where the action reads. That the
-- action names a drafted distribution is the guard on the proposal.
CREATE VIEW motion_returns.approval WITH (security_invoker = true) AS
SELECT m.args ->> 'distribution' AS distribution, m.motion
FROM motion.actions m
WHERE m.kind = 'distribution';

-- Each guard's WHENs, in this file and those after it, are
-- motion-returns' rules, shared/models/rules.ts, compiled by its driver,
-- but those it marks sqlOnly; _tests/conformance.test.ts holds them
-- equal.

-- returns:distribution:approve — the cited motion moved to approve
-- this distribution. That it closed and passed on its roll is
-- the motion feat's guard, motion.carried, attached through motion.cites.
CREATE FUNCTION motion_returns.approves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite a motion the coop holds.'
    WHEN NOT EXISTS (SELECT FROM motion_returns.approval a WHERE a.distribution = p.distribution AND a.motion = d.id)
      THEN 'motion ' || coalesce(p.motion::text, 'none') || ' does not approve distribution ' || coalesce(p.distribution::text, 'none') || '. Cite the motion that moved to approve it.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'distribution' AS distribution) p
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('returns:distribution:approve', 'motion_returns.approves(jsonb)', 'motion-returns');
SELECT motion.register_cite('returns:distribution:approve', 'approve-distribution', 'motion-returns');

-- motion:motion:propose — each rule the motion would adopt that marks a
-- value of the returns feat's is sound terms for the work share
-- (`returns.terms_flaw`), applies from the first day of a fiscal year,
-- and replaces the rule of the latest terms, if any; and no policy it
-- would end is one terms copy, since terms are replaced, never ended.
CREATE FUNCTION motion_returns.asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT CASE
      WHEN returns.terms_flaw(motion.marked(m.args ->> 'wording')) IS NOT NULL
        THEN returns.terms_flaw(motion.marked(m.args ->> 'wording'))
      WHEN coalesce(m.args ->> 'from', '') !~ '^[0-9]{4}-01-01$'
        THEN 'the work share''s terms apply from the first day of a fiscal year, as {"from": "2027-01-01"}'
      WHEN g.policy IS NOT NULL AND m.args ->> 'replaces' IS DISTINCT FROM g.policy
        THEN 'the work share''s terms replace the latest, ' || g.policy
    END AS r
    FROM motion.actions m
    LEFT JOIN LATERAL (SELECT t.policy FROM returns.adopted_terms t ORDER BY t."from" DESC, t.adopted DESC, t.id DESC LIMIT 1) g ON true
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'policy' AND m.args ->> 'kind' = 'rule'
      AND returns.reads(motion.marked(m.args ->> 'wording'))
    UNION ALL
    SELECT t.policy || ' are the work share''s terms: later terms replace them, and none end them'
    FROM motion.actions m
    JOIN returns.adopted_terms t ON t.policy = m.args ->> 'policy'
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'end'
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('motion:motion:propose', 'motion_returns.asks(jsonb)', 'motion-returns');

-- returns:terms:adopt — the cited motion adopted the rule the terms
-- copy. That it closed and passed on its roll is membership-motion's
-- guard, attached through motion.cites.
CREATE FUNCTION motion_returns.adopts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite a motion the coop holds.'
    WHEN r.motion IS DISTINCT FROM d.id OR r.kind IS DISTINCT FROM 'rule' OR m.kind IS DISTINCT FROM 'policy'
      THEN 'motion ' || coalesce(p.motion::text, 'none') || ' adopted no rule ' || coalesce(p.policy::text, 'none') || '. Cite the motion whose policy action adopted the rule.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'policy' AS policy) p
  LEFT JOIN motion.docket d ON d.id = p.motion
  LEFT JOIN policy.policy r ON r.id = p.policy
  LEFT JOIN motion.actions m ON m.motion = r.motion AND m.n = r.n;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('returns:terms:adopt', 'motion_returns.adopts(jsonb)', 'motion-returns');
SELECT motion.register_cite('returns:terms:adopt', 'adopt-policy', 'motion-returns');

GRANT USAGE ON SCHEMA motion_returns TO cella_app, cella_guards;
GRANT SELECT ON motion_returns.approval TO cella_app, cella_guards;
