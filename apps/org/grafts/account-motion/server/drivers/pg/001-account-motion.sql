CREATE SCHEMA account_motion;

-- Each guard's WHENs are account-motion's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly, and `asks` and
-- `subscribes`, no SELECT CASE over what a motion asks, SQL's alone;
-- _tests/conformance.test.ts holds them equal, and each THEN its
-- rule's words.

-- motion:motion:propose — each rule the motion would adopt that marks a
-- value of the account feat's is sound capital terms
-- (`account.terms_flaw`) and replaces the rule of the latest terms, those
-- whose rule applies latest, if any, never the terms that govern while
-- later ones wait; and no policy it would end is one terms copy, since
-- terms are replaced, never ended.
CREATE FUNCTION account_motion.asks(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r FROM (
    SELECT CASE
      WHEN account.terms_flaw(motion.marked(m.args ->> 'wording')) IS NOT NULL
        THEN account.terms_flaw(motion.marked(m.args ->> 'wording'))
      WHEN g.policy IS NOT NULL AND m.args ->> 'replaces' IS DISTINCT FROM g.policy
        THEN 'the capital''s terms replace the latest, ' || g.policy || ', which apply from ' || to_char(g."from", 'YYYY-MM-DD')
          || ': a rule replacing them names them and applies on or after that day'
    END AS r
    FROM motion.actions m
    LEFT JOIN LATERAL (SELECT t.policy, t."from" FROM account.adopted_terms t ORDER BY t."from" DESC, t.adopted DESC, t.id DESC LIMIT 1) g ON true
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'policy' AND m.args ->> 'kind' = 'rule'
      AND account.reads(motion.marked(m.args ->> 'wording'))
    UNION ALL
    SELECT t.policy || ' are the capital''s terms: later terms replace them, and none end them'
    FROM motion.actions m
    JOIN account.adopted_terms t ON t.policy = m.args ->> 'policy'
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'end'
  ) x
  WHERE r IS NOT NULL
  LIMIT 1;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('motion:motion:propose', 'account_motion.asks(jsonb)', 'account-motion');

-- account:terms:adopt — the cited motion adopted the rule the terms copy.
-- That it closed and passed on its roll is the motion feat's guard, motion.carried,
-- attached through motion.cites.
CREATE FUNCTION account_motion.adopts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite a motion the coop holds.'
    WHEN NOT EXISTS (
      SELECT FROM policy.policy r JOIN motion.actions m ON m.motion = r.motion AND m.n = r.n
      WHERE r.id = p.policy AND r.motion = d.id AND r.kind = 'rule' AND m.kind = 'policy'
    ) THEN 'the motion ' || coalesce(d.id::text, 'none') || ' adopted no such rule. Cite the motion that adopted the rule the terms copy.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'policy' AS policy) p
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('account:terms:adopt', 'account_motion.adopts(jsonb)', 'account-motion');
SELECT motion.register_cite('account:terms:adopt', 'adopt-policy', 'account-motion');

GRANT USAGE ON SCHEMA account_motion TO cella_app, cella_guards;

-- motion:motion:propose, and every action that puts a motion — each
-- admission the motion asks is one whose subscription would settle were
-- the motion closed on the verdict date: `account.subscribe_flaw` for its
-- shares that day, the same check the subscription's own guard makes at
-- the close. So a motion that could only forgo its admission is refused
-- when it is proposed, its reason saying what would fix it. That the
-- shares are a whole number is membership-motion's `asks`.
CREATE FUNCTION account_motion.subscribes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT f FROM (
    SELECT account.subscribe_flaw((m.args ->> 'shares')::integer, cella.verdict_date()) AS f, m.n
    FROM motion.actions m
    WHERE m.motion = payload ->> 'motion' AND m.kind = 'admit' AND m.args ->> 'shares' ~ '^[0-9]{1,9}$'
  ) x
  WHERE f IS NOT NULL
  ORDER BY n
  LIMIT 1;
END;

SELECT motion.register_ask_guard('account_motion.subscribes(jsonb)', 'account-motion');
