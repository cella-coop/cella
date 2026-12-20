-- What a passed motion carries into the books once it admits or excludes
-- a member, each citing it: the subscription, the withdrawal and the
-- freeze settle only once the motion closed and passed.
SELECT motion.register_cite('account:capital:subscribe', 'admit-member', 'account-motion');
SELECT motion.register_cite('account:capital:withdraw', 'exclude-member', 'account-motion');
SELECT motion.register_cite('account:account:freeze', 'exclude-member', 'account-motion');

-- Each guard's WHENs are account-motion's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly;
-- _tests/conformance.test.ts holds them equal, and each THEN its
-- rule's words.

-- account:capital:subscribe — the cited motion carries an action
-- admitting the member who subscribes, as the motion feat records it.
CREATE FUNCTION account_motion.admits(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite a motion the coop holds.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m WHERE m.motion = d.id AND m.kind = 'admit' AND m.args ->> 'member' = p.member
    ) THEN 'the motion ' || coalesce(d.id::text, 'none') || ' does not admit the member. Cite the motion that admitted them.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, payload ->> 'member' AS member) p
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

-- account:capital:withdraw, account:account:freeze — the cited motion
-- carries an action excluding the member whose capital is withdrawn, or
-- the holder whose accounts are frozen.
CREATE FUNCTION account_motion.excludes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no motion ' || coalesce(p.motion::text, 'none') || '. Cite a motion the coop holds.'
    WHEN NOT EXISTS (
      SELECT FROM motion.actions m WHERE m.motion = d.id AND m.kind = 'exclude' AND m.args ->> 'member' = p.member
    ) THEN 'the motion ' || coalesce(d.id::text, 'none') || ' does not exclude the member. Cite the motion that excluded them.'
  END
  FROM (SELECT payload ->> 'motion' AS motion, coalesce(payload ->> 'member', payload ->> 'holder') AS member) p
  LEFT JOIN motion.docket d ON d.id = p.motion;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('account:capital:subscribe', 'account_motion.admits(jsonb)', 'account-motion'),
  ('account:capital:withdraw', 'account_motion.excludes(jsonb)', 'account-motion'),
  ('account:account:freeze', 'account_motion.excludes(jsonb)', 'account-motion');
