CREATE SCHEMA account_membership;

-- The value of one share of the coop's capital, as its statutes set it.
CREATE TABLE account_membership.terms (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  share cella.amount NOT NULL
);
COMMENT ON TABLE account_membership.terms IS 'record: the value of one share of the coop''s capital, as its statutes set it';

-- What each member may draw on their account, granted in advance: the
-- right a draw spends.
CREATE TABLE account_membership.allowance (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  member text PRIMARY KEY,
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  amount cella.amount NOT NULL
);
COMMENT ON TABLE account_membership.allowance IS 'record: what a member may draw on their account, granted in advance';

-- Each guard's WHENs are account-membership's rules,
-- shared/models/rules.ts, compiled by its driver;
-- _tests/conformance.test.ts holds them equal, and each THEN its rule's
-- words.

-- account:account:freeze — a member who leaves has their capital frozen
-- until it is repaid, by the freeze that follows their exclusion or their
-- withdrawal: the holder is a member who has left, so no active member's
-- capital is frozen.
CREATE FUNCTION account_membership.freezes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'the holder is no member. Freeze the capital of a member.'
    WHEN m.status <> 'exited'
      THEN 'the holder is ' || coalesce(m.status::text, 'none') || ', and only the capital of a member who left is frozen. Freeze it once the member has left.'
  END
  FROM (SELECT payload ->> 'holder' AS holder) p
  LEFT JOIN membership.roster m ON m.address = p.holder;
END;

-- account:own:freeze — the same, and the holder left by their own
-- withdrawal, so an excluded member's capital is frozen only through the
-- motion that excluded them. Each command has its guard, so a rule judges
-- the commands it names, and no guard reads which one it judges.
CREATE FUNCTION account_membership.freezes_own(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'the holder is no member. Freeze the capital of a member.'
    WHEN m.status <> 'exited'
      THEN 'the holder is ' || coalesce(m.status::text, 'none') || ', and only the capital of a member who left is frozen. Freeze it once the member has left.'
    WHEN m.exit IS DISTINCT FROM 'withdrew'
      THEN 'the holder left by exclusion, not by their own withdrawal. Freeze it by account:account:freeze, citing the motion that excluded them.'
  END
  FROM (SELECT payload ->> 'holder' AS holder) p
  LEFT JOIN membership.roster m ON m.address = p.holder;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('account:account:freeze', 'account_membership.freezes(jsonb)', 'account-membership'),
  ('account:own:freeze', 'account_membership.freezes_own(jsonb)', 'account-membership');

-- freezes_own reads the holder through membership's published query, and
-- the holder is the member the op names, so the op binds no end there
-- (architecture/grafts.md, "Permission propagation"): a member is no end, as a
-- person is, and core's guard on the power judges withdraw-membership
-- over the account's circle alone.
SELECT circle_person.register_unbound('account:own:freeze', 'holder', 'account-membership');

-- Each member's capital: their shares at the share's value, the account
-- that holds it, whether it is frozen, and what they may draw.
CREATE VIEW account_membership.capital AS
SELECT m.address AS member, mp.name, m.status, m.shares, cella.minor(t.share) AS value,
       m.shares * cella.minor(t.share) AS subscribed,
       a.code AS account, coalesce(a.frozen, false) AS frozen,
       cella.minor(w.amount) AS allowance
FROM membership.roster m JOIN person.person mp ON mp.address = m.address
CROSS JOIN account_membership.terms t
LEFT JOIN account.accounts a ON a.holder = m.address AND a.parent = account.code('paid-capital')
LEFT JOIN account_membership.allowance w ON w.member = m.address;

GRANT USAGE ON SCHEMA account_membership TO cella_app, cella_guards;
GRANT SELECT ON account_membership.terms, account_membership.allowance, account_membership.capital TO cella_app, cella_guards;

-- Whether a member holds a capital account not yet frozen, so the freeze
-- that follows their exit has something to freeze. It runs as its owner,
-- since whoever closed the motion may read no colleague's capital, and
-- says no more than whether there is one.
CREATE FUNCTION account_membership.unfrozen(member text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT EXISTS (SELECT FROM account.accounts a WHERE a.holder = unfrozen.member AND NOT a.frozen);
END;

REVOKE EXECUTE ON FUNCTION account_membership.unfrozen(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION account_membership.unfrozen(text) TO cella_app;
