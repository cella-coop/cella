CREATE SCHEMA motion_returns;

-- The motion of the members that approves a year's distribution. Both
-- sides are referenced by id, with no foreign key into either feat.
CREATE TABLE motion_returns.approval (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  distribution text PRIMARY KEY,
  motion text NOT NULL
);

-- Each guard's WHENs, in this file and those after it, are
-- motion-returns' rules, ts/shared/models/rules.ts, compiled by its driver,
-- but those it marks sqlOnly; ts/_tests/conformance.test.ts holds them
-- equal.

-- returns:distribution:approve — the cited motion is the one that
-- approves this distribution. That it closed and passed on its roll is
-- the motion feat's guard, motion.carried, attached through motion.cites.
CREATE FUNCTION motion_returns.approves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion, 'is cited')
    WHEN a.motion IS DISTINCT FROM d.id THEN d.id || ' does not approve ' || coalesce(p.distribution, 'a distribution')
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'distribution' AS distribution) p
  LEFT JOIN motion.motion d ON d.id = p.motion
  LEFT JOIN motion_returns.approval a ON a.distribution = p.distribution;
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
    FROM motion.action m
    LEFT JOIN LATERAL (SELECT t.policy FROM returns.terms t ORDER BY t."from" DESC, t.adopted DESC, t.id DESC LIMIT 1) g ON true
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'policy' AND m.args ->> 'kind' = 'rule'
      AND returns.reads(motion.marked(m.args ->> 'wording'))
    UNION ALL
    SELECT t.policy || ' are the work share''s terms: later terms replace them, and none end them'
    FROM motion.action m
    JOIN returns.terms t ON t.policy = m.args ->> 'policy'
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
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion, 'is cited')
    WHEN r.motion IS DISTINCT FROM d.id OR r.kind IS DISTINCT FROM 'rule' OR m.kind IS DISTINCT FROM 'policy'
      THEN d.id || ' adopted no rule ' || coalesce(p.policy, '')
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'policy' AS policy) p
  LEFT JOIN motion.motion d ON d.id = p.motion
  LEFT JOIN policy.policy r ON r.id = p.policy
  LEFT JOIN motion.action m ON m.motion = r.motion AND m.n = r.n;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('returns:terms:adopt', 'motion_returns.adopts(jsonb)', 'motion-returns');
SELECT motion.register_cite('returns:terms:adopt', 'adopt-policy', 'motion-returns');

GRANT USAGE ON SCHEMA motion_returns TO cella_app, cella_guards;
GRANT SELECT, INSERT ON motion_returns.approval TO cella_app;
GRANT SELECT ON motion_returns.approval TO cella_guards;
