CREATE SCHEMA returns;

-- The statutes' terms for each year's work share: how it divides among the
-- workers, and what part of an associate's part is employed in shares of
-- the capital rather than paid. A SCOP gives at least 25 % of its surplus
-- to all its employees, associates or not, who count in it at the year's
-- close (loi n° 78-763, art. 33, 3°; BOI-BIC-PTP-10-30, § 90), divided in
-- proportion to pay, to time worked, in equal parts, or by a mix of these
-- (Code du travail, art. L3324-5; BOI-BIC-PTP-10-30, § 170 and 280); never
-- by revenue, which the law does not offer. Employing a part in shares is
-- reserved to the associates employed in the coop (art. R3323-11), and
-- what is employed so is blocked five years from the first day of the
-- sixth month after the year (art. L3324-10). Terms are a rule the
-- members adopt by motion, its values named for this feat and copied here
-- as it is adopted; they govern from the fiscal year their rule applies
-- in, until later terms do.
CREATE TABLE returns.terms (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id text PRIMARY KEY,
  -- The rule they copy, `m-2026-013/1`, by its id in the policy register.
  policy text NOT NULL UNIQUE,
  "from" integer NOT NULL CHECK ("from" BETWEEN 1900 AND 9999),
  salary numeric(5, 2) NOT NULL DEFAULT 0 CHECK (salary BETWEEN 0 AND 100),
  hours numeric(5, 2) NOT NULL DEFAULT 0 CHECK (hours BETWEEN 0 AND 100),
  equal numeric(5, 2) NOT NULL DEFAULT 0 CHECK (equal BETWEEN 0 AND 100),
  capital numeric(5, 2) NOT NULL DEFAULT 0 CHECK (capital BETWEEN 0 AND 100),
  adopted date NOT NULL
);

COMMENT ON COLUMN returns.terms.salary IS 'not personal: the weight the statutes give pay, a percent';

-- Adopted terms never change; later terms replace them from their year.
-- Their body, a free-form discussion, is not a term: an update that
-- changes no other column, their id included, passes, so a save repeated
-- does too.
CREATE FUNCTION returns.stays_adopted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF to_jsonb(NEW) - 'body' = to_jsonb(OLD) - 'body' THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION '% were adopted on %', OLD.id, OLD.adopted
    USING ERRCODE = 'triggered_action_exception';
END
$$;

CREATE TRIGGER stays_adopted BEFORE UPDATE OR DELETE ON returns.terms
  FOR EACH ROW EXECUTE FUNCTION returns.stays_adopted();

-- The terms governing a year: those from the latest year not after it,
-- the latest adopted where two start the same year.
CREATE FUNCTION returns.terms_for(year integer) RETURNS text
LANGUAGE sql STABLE
RETURN (
  SELECT t.id FROM returns.terms t
  WHERE t."from" <= year
  ORDER BY t."from" DESC, t.adopted DESC, t.id DESC
  LIMIT 1
);

-- What terms divide the work share by: one basis, or a mix.
CREATE FUNCTION returns.basis_of(ref text) RETURNS text
LANGUAGE sql STABLE
RETURN (
  SELECT CASE WHEN t.salary = 100 THEN 'salary' WHEN t.hours = 100 THEN 'hours' WHEN t.equal = 100 THEN 'equal' ELSE 'mix' END
  FROM returns.terms t WHERE t.id = ref
);

-- A year's distribution of its surplus, one per financial year, and how
-- the statutes split it, one share per kind: the work share, the legal
-- reserve, the development fund and the interest on capital. A share of
-- nothing has no row. The split is drafted, approved by the assembly once
-- its year is closed, and then distributed: posted to the books, after
-- which what each part employs in shares is credited to its associate's
-- capital, by a write of its own.
CREATE TABLE returns.distribution (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id text PRIMARY KEY,
  year integer NOT NULL UNIQUE CHECK (year BETWEEN 1900 AND 9999),
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  surplus cella.amount NOT NULL,
  -- How the work share divides among the workers, as the year's terms
  -- say: by salary, by hours worked, equally, or by a mix of these.
  basis text NOT NULL CHECK (basis IN ('salary', 'hours', 'equal', 'mix')),
  approved date,
  distributed date,
  CHECK (distributed IS NULL OR (approved IS NOT NULL AND distributed >= approved))
);

CREATE TABLE returns.share (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  distribution text NOT NULL REFERENCES returns.distribution,
  kind text NOT NULL CHECK (kind IN ('work', 'legal', 'development', 'interest')),
  percent numeric(5, 2) NOT NULL CHECK (percent > 0 AND percent <= 100),
  amount cella.amount NOT NULL,
  PRIMARY KEY (distribution, kind)
);

-- A distribution is approved once, and its split never changes after; it
-- is distributed once, after it is approved. Its body, a free-form
-- discussion, is not part of the split: the trigger fires on an update
-- that sets any column but the body, so a save of the body alone passes,
-- before or after it is approved or distributed, and when repeated. It
-- fires by the columns an update sets, not by the values it changes:
-- distributing again on the day it was distributed sets `distributed`
-- to the date it holds, and is refused as distributing on another day
-- is. A column `returns.distribution` gains is added to its list.
CREATE FUNCTION returns.stays_approved() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.distributed IS NOT NULL THEN
    RAISE EXCEPTION 'the % surplus was distributed on %', OLD.year, OLD.distributed
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF OLD.approved IS NOT NULL
    AND (NEW.approved, NEW.year, NEW.currency, cella.minor(NEW.surplus), NEW.basis) IS DISTINCT FROM (OLD.approved, OLD.year, OLD.currency, cella.minor(OLD.surplus), OLD.basis) THEN
    RAISE EXCEPTION 'the % surplus was approved on %', OLD.year, OLD.approved
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NEW.distributed IS NOT NULL AND NEW.approved IS NULL THEN
    RAISE EXCEPTION '% is not approved by the assembly', OLD.id
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER stays_approved BEFORE UPDATE OF circle, id, year, currency, surplus, basis, approved, distributed ON returns.distribution
  FOR EACH ROW EXECUTE FUNCTION returns.stays_approved();

CREATE FUNCTION returns.share_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM returns.distribution d WHERE d.id = coalesce(NEW.distribution, OLD.distribution) AND d.approved IS NOT NULL) THEN
    RAISE EXCEPTION 'the split of % is approved and never changes', coalesce(NEW.distribution, OLD.distribution)
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN coalesce(NEW, OLD);
END
$$;

CREATE TRIGGER share_fixed BEFORE INSERT OR UPDATE OR DELETE ON returns.share
  FOR EACH ROW EXECUTE FUNCTION returns.share_fixed();

-- A share's amount in cents, nothing where the split holds none.
CREATE FUNCTION returns.share_of(ref text, of text) RETURNS bigint
LANGUAGE sql STABLE
RETURN coalesce((SELECT cella.minor(s.amount) FROM returns.share s WHERE s.distribution = ref AND s.kind = of), 0);

-- The cents of a distribution's work share each basis divides, by its
-- year's terms, to the cent: the work share split by the terms' weights
-- with `cella.allocate`, so the portions add up to it.
CREATE FUNCTION returns.portion(ref text, of text) RETURNS bigint
LANGUAGE sql STABLE
RETURN coalesce((
  SELECT (cella.allocate(
    cella.amount(returns.share_of(d.id, 'work')),
    ARRAY[(t.salary * 100)::bigint, (t.hours * 100)::bigint, (t.equal * 100)::bigint]
  ))[array_position(ARRAY['salary', 'hours', 'equal'], of)]
  FROM returns.distribution d
  JOIN returns.terms t ON t.id = returns.terms_for(d.year)
  WHERE d.id = ref AND returns.share_of(d.id, 'work') > 0 AND t.salary + t.hours + t.equal > 0
), 0);

-- Each worker's part of a distribution's work share, by basis: what they
-- were paid that year, in minor units of `paid_in`, the currency of their
-- pay, which need not be the distribution's; the minutes they worked; or
-- one equal part; and the minor units of the distribution's currency it
-- gave them. A part by pay, and only it, names `paid_in`, so a quantity
-- that is money always says its currency. The graft that knows each basis
-- divides its portion when the distribution is approved, in that write; a
-- part of nothing has no row.
CREATE TABLE returns.part (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  distribution text NOT NULL REFERENCES returns.distribution,
  worker text NOT NULL,
  basis text NOT NULL CHECK (basis IN ('salary', 'hours', 'equal')),
  quantity bigint CHECK (quantity > 0),
  paid_in char(3) CHECK (paid_in ~ '^[A-Z]{3}$'),
  amount cella.amount,
  PRIMARY KEY (distribution, worker, basis),
  CHECK ((basis = 'salary') = (paid_in IS NOT NULL))
);

COMMENT ON COLUMN returns.part.worker IS 'not personal: the worker''s pseudonymous address';

-- Parts are made in the write that approves, and never change after, but
-- for the notary's redaction once their clock runs out.
CREATE FUNCTION returns.part_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND cella.redacting() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' AND EXISTS (
    SELECT FROM returns.distribution d WHERE d.id = NEW.distribution AND d.approved = cella.verdict_date() AND d.distributed IS NULL
  ) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'the parts of % are made when it is approved, and never change', coalesce(NEW.distribution, OLD.distribution)
    USING ERRCODE = 'triggered_action_exception';
END
$$;

CREATE TRIGGER part_fixed BEFORE INSERT OR UPDATE OR DELETE ON returns.part
  FOR EACH ROW EXECUTE FUNCTION returns.part_fixed();

-- Each basis's parts of a distribution, against its portion.
CREATE FUNCTION returns.divided(ref text)
RETURNS TABLE (basis text, parts bigint, portion bigint)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT b.kind,
         coalesce((SELECT sum(cella.minor(p.amount)) FROM returns.part p WHERE p.distribution = ref AND p.basis = b.kind), 0)::bigint,
         returns.portion(ref, b.kind)
  FROM unnest(ARRAY['salary', 'hours', 'equal']) WITH ORDINALITY AS b (kind, n)
  ORDER BY b.n;
END;

-- Each worker's statement for a year: their part of the work share, in
-- all and by basis, owned by the circle that owns its distribution.
-- A distribution's parts are in its one currency, so each statement sums
-- like with like.
CREATE VIEW returns.statement AS
SELECT p.distribution || ':' || p.worker AS id, p.distribution, d.year, p.worker, d.circle,
       sum(cella.minor(p.amount))::bigint AS amount,
       coalesce(sum(cella.minor(p.amount)) FILTER (WHERE p.basis = 'salary'), 0)::bigint AS salary,
       coalesce(sum(cella.minor(p.amount)) FILTER (WHERE p.basis = 'hours'), 0)::bigint AS hours,
       coalesce(sum(cella.minor(p.amount)) FILTER (WHERE p.basis = 'equal'), 0)::bigint AS equal
FROM returns.part p
JOIN returns.distribution d ON d.id = p.distribution
GROUP BY p.distribution, d.year, p.worker, d.circle;

-- Each guard's WHENs are returns' rules,
-- shared/models/rules.ts, compiled by its driver, but those it
-- marks sqlOnly and the guards it lists sqlOnly, and the THENs of
-- those from rules their words, its reason and its fix with the values
-- it read; _tests/conformance.test.ts holds them equal.

-- returns:distribution:approve — the write approved the split on the
-- verdict date, once its year was over; the shares add up to the surplus,
-- each at its percent to the cent; and they honour the floors of a SCOP's
-- surplus, loi n° 78-763 du 19 juillet 1978, art. 33: the work share at
-- least 25 % (3°), and the interest on capital no more than the reserves'
-- share (1° and 2°) nor the work share (4°). The legal reserve's 15 % (1°)
-- holds until the reserve reaches the highest capital, which the books
-- know: it is returns-transaction's guard; that every period of the year
-- is closed, account-returns's.
CREATE FUNCTION returns.splits(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no distribution ' || coalesce(x.distribution::text, 'none') || '. Name a year the coop drafted a distribution for.'
    WHEN d.approved IS DISTINCT FROM cella.verdict_date()
      THEN coalesce(d.id::text, 'none') || ' was not approved by this write. Approve a drafted distribution.'
    WHEN cella.verdict_date() < make_date(d.year + 1, 1, 1)
      THEN coalesce(d.year::text, 'none') || ' is not over. Approve it once its year is over.'
    WHEN (SELECT coalesce(sum(cella.minor(s.amount)), 0) FROM returns.share s WHERE s.distribution = d.id) <> cella.minor(d.surplus)
      THEN coalesce(d.id::text, 'none') || '''s shares make '
        || coalesce((SELECT coalesce(sum(cella.minor(s.amount)), 0) FROM returns.share s WHERE s.distribution = d.id)::text, 'none')
        || ' cents, not its surplus of ' || coalesce(cella.minor(d.surplus)::text, 'none') || '. Draft the split again.'
    WHEN EXISTS (
      SELECT FROM returns.share s
      WHERE s.distribution = d.id AND abs(cella.minor(s.amount) * 100 - cella.minor(d.surplus) * s.percent) >= 100
    ) THEN coalesce(d.id::text, 'none') || '''s ' || coalesce((
        SELECT min(s.kind) FROM returns.share s
        WHERE s.distribution = d.id AND abs(cella.minor(s.amount) * 100 - cella.minor(d.surplus) * s.percent) >= 100
      )::text, 'none') || ' share is not its percent of the surplus. Draft the split again.'
    WHEN returns.share_of(d.id, 'work') * 4 < cella.minor(d.surplus)
      THEN coalesce(d.id::text, 'none') || '''s work share is under 25 % of the surplus (loi 78-763, art. 33, 3°). Raise the work share.'
    WHEN returns.share_of(d.id, 'interest') > returns.share_of(d.id, 'legal') + returns.share_of(d.id, 'development')
      THEN coalesce(d.id::text, 'none') || '''s interest on capital exceeds what it puts in reserve (loi 78-763, art. 33, 4°). Lower the interest, or raise the reserves.'
    WHEN returns.share_of(d.id, 'interest') > returns.share_of(d.id, 'work')
      THEN coalesce(d.id::text, 'none') || '''s interest on capital exceeds the work share (loi 78-763, art. 33, 4°). Lower the interest, or raise the work share.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  LEFT JOIN returns.distribution d ON d.id = x.distribution;
END;

-- returns:distribution:approve — the year has adopted terms, the
-- distribution names their basis, and each basis's parts add up to its
-- portion of the work share, to the cent. That each part is the worker's
-- due on its basis is the guard of the graft that divides it.
CREATE FUNCTION returns.divides(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN NULL
    WHEN returns.terms_for(d.year) IS NULL THEN d.year || ' has no adopted terms dividing its work share'
    WHEN d.basis IS DISTINCT FROM returns.basis_of(returns.terms_for(d.year))
      THEN d.id || ' divides its work share by ' || d.basis || ', not by ' || returns.basis_of(returns.terms_for(d.year))
        || ' as ' || returns.terms_for(d.year) || ' say'
    WHEN EXISTS (SELECT FROM returns.divided(d.id) v WHERE v.parts <> v.portion)
      THEN (
        SELECT d.id || '''s parts by ' || v.basis || ' make ' || v.parts || ' cents, not its portion of ' || v.portion
        FROM returns.divided(d.id) v WHERE v.parts <> v.portion LIMIT 1
      )
  END
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  LEFT JOIN returns.distribution d ON d.id = x.distribution;
END;

-- returns:distribution:distribute — the write distributed an approved
-- split on the verdict date. What it posts is the guard of the graft that
-- posts.
CREATE FUNCTION returns.distributes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no distribution ' || coalesce(x.distribution::text, 'none') || '. Name a year the coop drafted a distribution for.'
    WHEN d.approved IS NULL THEN coalesce(d.id::text, 'none') || ' is not approved by the assembly. Approve it by motion first.'
    WHEN d.distributed IS DISTINCT FROM cella.verdict_date()
      THEN coalesce(d.id::text, 'none') || ' was not distributed by this write. Distribute an approved distribution.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution) x
  LEFT JOIN returns.distribution d ON d.id = x.distribution;
END;

-- returns:part:employ — a part is employed in shares once its split is
-- distributed, and the worker the payload names has a part in it. What
-- it buys, and its credit, are the guards of the graft that credits.
CREATE FUNCTION returns.employs(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN d.id IS NULL THEN 'no distribution ' || coalesce(x.distribution::text, 'none') || '. Name a year the coop drafted a distribution for.'
    WHEN d.distributed IS NULL THEN coalesce(d.id::text, 'none') || ' is not distributed. Distribute it first.'
    WHEN NOT EXISTS (SELECT FROM returns.part p WHERE p.distribution = d.id AND p.worker = x.worker)
      THEN 'the member has no part in ' || coalesce(d.id::text, 'none') || '. Name a member it gives a part.'
  END
  FROM (SELECT payload ->> 'distribution' AS distribution, payload ->> 'member' AS worker) x
  LEFT JOIN returns.distribution d ON d.id = x.distribution;
END;

-- returns:terms:adopt — the write copied the rule it names into the
-- terms on the verdict date (`returns.copies`, beside the rule's
-- functions, holds them to its values); their weights divide the whole work share; and no year they would
-- govern has its distribution approved already. That the members decided
-- them is motion-returns's.
CREATE FUNCTION returns.adopts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN t.id IS NULL THEN 'no terms copy ' || coalesce(x.policy::text, 'none') || '. Name a rule the coop adopted.'
    WHEN t.id IS DISTINCT FROM x.terms OR t.adopted IS DISTINCT FROM cella.verdict_date()
      THEN coalesce(t.id::text, 'none') || ' were not adopted by this write. Adopt the terms the payload names.'
    WHEN t.salary + t.hours + t.equal <> 100
      THEN coalesce(t.id::text, 'none') || ' divide ' || coalesce((t.salary + t.hours + t.equal)::text, 'none')
        || ' % of the work share, not 100 %. Weigh salary, hours and equal to 100 %.'
    WHEN EXISTS (SELECT FROM returns.distribution d WHERE d.year >= t."from" AND d.approved IS NOT NULL)
      THEN coalesce(t.id::text, 'none') || ' would govern '
        || coalesce((SELECT min(d.year) FROM returns.distribution d WHERE d.year >= t."from" AND d.approved IS NOT NULL)::text, 'none')
        || ', whose distribution is approved. Adopt terms from a year not yet approved.'
  END
  FROM (SELECT payload ->> 'policy' AS policy, payload ->> 'terms' AS terms) x
  LEFT JOIN returns.terms t ON t.policy = x.policy;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('returns:distribution:approve', 'returns.splits(jsonb)', 'returns'),
  ('returns:distribution:approve', 'returns.divides(jsonb)', 'returns'),
  ('returns:distribution:distribute', 'returns.distributes(jsonb)', 'returns'),
  ('returns:part:employ', 'returns.employs(jsonb)', 'returns'),
  ('returns:terms:adopt', 'returns.adopts(jsonb)', 'returns');

GRANT USAGE ON SCHEMA returns TO cella_app, cella_guards;
GRANT SELECT ON returns.terms, returns.distribution, returns.share, returns.part, returns.statement TO cella_app, cella_guards;
GRANT INSERT ON returns.part TO cella_app;
GRANT INSERT ON returns.terms TO cella_app;
GRANT UPDATE (approved, distributed) ON returns.distribution TO cella_app;

-- What the grafts joining returns call, published as its queries
-- (architecture/package.md, "Queries in SQL").
COMMENT ON FUNCTION returns.portion(text, text) IS 'query: the cents of a distribution''s work share a basis divides';
COMMENT ON FUNCTION returns.share_of(text, text) IS 'query: a share''s amount in cents';
COMMENT ON FUNCTION returns.terms_for(integer) IS 'query: the terms governing a year';
