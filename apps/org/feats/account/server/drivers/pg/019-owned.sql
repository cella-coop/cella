-- Every account op on a record that exists judges its power
-- over that record's own circle, read from the record itself,
-- never over a circle its payload names: core's guard on the power
-- reads it (`circle_person.register_owning`), so a payload naming
-- another circle is refused where the actor holds no power over the
-- record's. The capital's ops, which the account-membership grafts
-- handle, register theirs there.

-- account:period:close: the owning circle of the period the payload's
-- `month` names.
CREATE FUNCTION account.owning_month(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT r.circle FROM account.period r WHERE r.month = (owning_month.payload ->> 'month');
END;

SELECT circle_person.register_owning('account:period:close', 'account.owning_month(jsonb)', 'account');

-- account:own:freeze: the owning circle of the accounts the payload
-- names, the first by its name where they are of several, which
-- `account.freezes` refuses.
CREATE FUNCTION account.owning_accounts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT min(r.circle) FROM account.account r
  WHERE r.code IN (SELECT jsonb_array_elements_text(owning_accounts.payload -> 'accounts'));
END;

SELECT circle_person.register_owning('account:own:freeze', 'account.owning_accounts(jsonb)', 'account');
