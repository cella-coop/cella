-- How each action that writes this graft's schema applies to the state
-- before it (architecture/commands.md, "Folds").

-- account:capital:spread: the member's plan, in the currency the entry
-- names, the coop's base where it names none, each instalment as its
-- commitment, from the entry's day, counting the instalments their pay
-- withheld before it, as its handler counts them.
CREATE FUNCTION account_membership_payslip_transaction.fold_spread(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  PERFORM cella.commits('account_membership_payslip_transaction.plan.each', p ->> 'member', (entry ->> 'n')::bigint, p -> 'each');
  INSERT INTO account_membership_payslip_transaction.plan (member, instalments, currency, each, since, prior)
  VALUES (p ->> 'member', (p ->> 'instalments')::integer, coalesce(p ->> 'currency', cella.base()), NULL, (entry ->> 'date')::date,
          (SELECT count(*) FROM account_membership_payslip_transaction.withheld w WHERE w.member = p ->> 'member'))
  ON CONFLICT (member) DO UPDATE SET instalments = EXCLUDED.instalments, currency = EXCLUDED.currency, each = EXCLUDED.each, since = EXCLUDED.since, prior = EXCLUDED.prior;
END
$$;

-- payslip:run:pay: each instalment the payment withheld, as `keeps`
-- kept it once payslip-transaction's fold has posted the payment: what
-- it withheld from each associate and what it paid in through their pay,
-- as the commitments its payload keeps of them, each in the currency of
-- the associate's plan, as the run's write kept it.
CREATE FUNCTION account_membership_payslip_transaction.fold_pay(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  n bigint := (entry ->> 'n')::bigint;
  k record;
BEGIN
  FOR k IN SELECT x.field, x.subject, x.cents
           FROM jsonb_to_recordset(coalesce(p -> 'kept', '[]')) AS x (field text, subject text, cents jsonb)
           WHERE x.field IN ('account_membership_payslip_transaction.withheld.amount', 'account_membership_transaction.paid.amount')
           ORDER BY x.field DESC, x.subject LOOP
    PERFORM cella.commits(k.field, k.subject, n, k.cents);
    IF k.field = 'account_membership_payslip_transaction.withheld.amount' THEN
      INSERT INTO account_membership_payslip_transaction.withheld (month, member, currency, amount, entry)
      VALUES (p ->> 'month', k.subject, account_membership_payslip_transaction.currency_of(k.subject), NULL, p ->> 'entry');
    ELSE
      PERFORM account_membership_transaction.pay_in(p ->> 'entry', k.subject, NULL, 'pay', account_membership_payslip_transaction.currency_of(k.subject));
    END IF;
  END LOOP;
END
$$;

SELECT cella.lets_fold('account:capital:spread', 1, 'account_membership_payslip_transaction.fold_spread(jsonb)', 'account-membership-payslip-transaction');
SELECT cella.lets_fold('payslip:run:pay', 1, 'account_membership_payslip_transaction.fold_pay(jsonb)', 'account-membership-payslip-transaction');

-- The version of each domain event its evolve makes, which the notary
-- stamps on each entry of the op (architecture/record-changes.md, "Domain events over
-- time"; shared/models/evolve.ts): a spread's `spread`, and a run's
-- payment's `withheld`.
SELECT cella.lets_version('account:capital:spread', 'spread', 1);
SELECT cella.lets_version('payslip:run:pay', 'withheld', 1);
