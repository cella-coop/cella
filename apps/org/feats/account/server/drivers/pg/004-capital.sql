-- A member's capital account is opened when they subscribe and frozen when
-- they leave, until it is repaid; a frozen account never thaws. Which
-- member holds one, and when, is the account-membership graft's.
CREATE FUNCTION account.stays_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.frozen AND NOT NEW.frozen THEN
    RAISE EXCEPTION '% is frozen until it is repaid', OLD.code
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER stays_frozen BEFORE UPDATE OF frozen ON account.account
  FOR EACH ROW EXECUTE FUNCTION account.stays_frozen();

GRANT INSERT ON account.account TO cella_app;
GRANT UPDATE (frozen) ON account.account TO cella_app;

-- Each guard's WHENs are account's rules, shared/models/rules.ts,
-- compiled by its driver, but those it marks sqlOnly;
-- _tests/conformance.test.ts holds them equal, and each THEN its
-- rule's words.

-- account:account:freeze — the accounts the payload names are exactly
-- those the holder holds, each frozen: the write froze every one. They
-- are of one circle, the circle the payload names, which the guards of
-- power and enabling judge the freeze over: a freeze changes accounts of
-- one circle, so the circle it names covers them all. That the holder
-- left is account-membership's guard.
CREATE FUNCTION account.freezes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.holder IS NULL THEN 'a freeze names whose accounts it freezes. Name the holder.'
    WHEN (SELECT count(*) FROM account.account a WHERE a.holder = p.holder AND NOT a.frozen) <> 0
      THEN 'an account the holder holds is not frozen (' || coalesce(((SELECT count(*) FROM account.account a WHERE a.holder = p.holder AND NOT a.frozen))::text, 'none') || ' in all). Freeze every account they hold.'
    WHEN coalesce((SELECT array_agg(a.code ORDER BY a.code) FROM account.account a WHERE a.holder = p.holder), '{}')
      IS DISTINCT FROM coalesce((SELECT array_agg(c ORDER BY c) FROM jsonb_array_elements_text(payload -> 'accounts') c), '{}')
      THEN 'the freeze names other accounts than those the holder holds. Name every account they hold, and no other.'
    WHEN (SELECT count(DISTINCT a.circle) FROM account.account a WHERE a.holder = p.holder) > 1
      THEN 'the holder holds accounts in several circles, ' || coalesce(((SELECT string_agg(DISTINCT a.circle, ', ' ORDER BY a.circle) FROM account.account a WHERE a.holder = p.holder))::text, 'none') || ': a freeze changes accounts of one circle, so the circle it names covers them all. Keep the holder''s accounts in one circle before freezing them.'
    WHEN payload ->> 'circle' IS DISTINCT FROM (SELECT min(a.circle) FROM account.account a WHERE a.holder = p.holder)
      THEN 'the freeze names ' || coalesce((payload ->> 'circle')::text, 'none') || ', another circle than its accounts'', ' || coalesce(((SELECT string_agg(DISTINCT a.circle, ', ' ORDER BY a.circle) FROM account.account a WHERE a.holder = p.holder))::text, 'none') || '. Name the circle of the accounts it freezes.'
  END
  FROM (SELECT payload ->> 'holder' AS holder) p;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('account:account:freeze', 'account.freezes(jsonb)', 'account');

-- account:own:freeze, account:own:withdraw — the same freeze and
-- withdrawal of capital as the member's own, once they withdrew by their
-- right: the holder, or the member, the payload names is the actor,
-- whatever mandate grants withdraw-membership, since whose withdrawal it
-- follows is identity, not a power. Each op registers whose capital it
-- concerns too (020-own.sql and account-membership-transaction's
-- 008-own.sql), for core's guard on the power. That they left by their
-- own withdrawal is the grafts' guards'.
CREATE FUNCTION account.owns(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.whose IS DISTINCT FROM cella.actor()
      THEN 'a member freezes and withdraws their own capital alone. Sign in as the member whose capital it is.'
  END
  FROM (SELECT coalesce(payload ->> 'holder', payload ->> 'member') AS whose) p;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('account:own:freeze', 'account.freezes(jsonb)', 'account'),
  ('account:own:freeze', 'account.owns(jsonb)', 'account'),
  ('account:own:withdraw', 'account.owns(jsonb)', 'account');

-- Each is the member's own right's, `withdraw-membership`, which the
-- membership feat's guard checks the actor holds.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('account:own:freeze', 'withdraw-membership', NULL, 'account'),
  ('account:own:withdraw', 'withdraw-membership', NULL, 'account');
