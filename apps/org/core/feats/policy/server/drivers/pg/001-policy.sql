-- The policy register: every policy a circle adopted by motion, its kind,
-- its wordings, the values marked in its legal wording, the motion and
-- the action of it that adopted it, the day it applies from and the day
-- it ends, the policy it replaces, the action that ended it and the
-- default it takes; and the legal forms cella offers, with their default
-- policies. A core
-- library's, beside the notary: it knows no feat, so a motion is named by
-- its id and no foreign key leaves the schema. Only `policy.adopt` and `policy.end` write it,
-- inside a write a motion carries; every slice reads its policies and
-- values, and only the app reads the wording, which no guard reads. A
-- form's defaults are written by its migration alone, through
-- `policy.offer`.
CREATE SCHEMA policy;

-- A legal form in a region, as cella offers it: a kind of coop the law
-- knows, `scop-sarl-fr`, a SCOP SARL in France, with its ready-made
-- policies. Cella offers the forms; an org chooses one.
CREATE TABLE policy.form (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9-]*$'),
  label text NOT NULL,
  region text NOT NULL
);

-- A default policy of a form, `scop-sarl-fr:ordinary`, in the form's
-- order: its kind, its wordings and their hash, as `policy.offered_hash` makes
-- it, perhaps the procedure that alone changes it, the law it states, by
-- its article, or none where it is cella's practice, and the day a coop
-- lawyer reviewed it, empty until one has. Only `policy.offer` writes it,
-- from a form's migration.
CREATE TABLE policy.default (
  id text PRIMARY KEY,
  form text NOT NULL REFERENCES policy.form,
  key text NOT NULL CHECK (key ~ '^[a-z][a-z0-9-]*$'),
  n integer NOT NULL CHECK (n > 0),
  kind text NOT NULL CHECK (kind IN ('mandate', 'rule', 'procedure')),
  legal text NOT NULL,
  friendly text,
  hash bytea NOT NULL,
  protected text CHECK (protected ~ '^[a-z][a-z-]*$'),
  source text CHECK (btrim(source) <> ''),
  reviewed date,
  UNIQUE (form, key),
  UNIQUE (form, n),
  CHECK (id = form || ':' || key)
);

-- Every wording a default was offered with, by the day it is in force
-- from: its kind, its wordings and their hash, and the procedure that
-- alone changes it. The newest is the default as it reads now; a policy
-- takes the one in force on its verdict date (`policy.takes_flaw`), so a
-- log folds as it was carried into a database holding a newer one. A
-- default's first wording is in force from the start, `-infinity`, so a
-- log older than its form's migration folds by it. Only `policy.offer`
-- writes it.
CREATE TABLE policy.offering (
  id text NOT NULL REFERENCES policy.default,
  since date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('mandate', 'rule', 'procedure')),
  legal text NOT NULL,
  friendly text,
  hash bytea NOT NULL,
  protected text CHECK (protected ~ '^[a-z][a-z-]*$'),
  PRIMARY KEY (id, since)
);

-- A legal mandate of a form, `scop-sarl-fr:withdraw-membership`: a power
-- the law prescribes, held by every org of the form while the law stands,
-- from its founding, adopted by no motion. Its grantee is `person`, every
-- person the org knows, `root`, the members of the org's root circle, or
-- `every`, the members of every circle; its power, its scope, always
-- `holder`, since a legal mandate opens no one else's rows, perhaps a
-- limit in the minor units of its currency, what it lets its holder do
-- (`says`), and the law it states, by its article (`source`). Its issuer
-- is the law, no circle, so nothing is issued under it. The law changing
-- is cella changing: a release appends a row naming the row it supersedes
-- (`supersedes`) from the day it does (`from`), never editing the old
-- one, so a row ends on the `from` of the first row superseding it, or on
-- the `until` the law fixed when it was written; a law repealed with no
-- successor is a row superseding it that grants nothing (`power` null).
-- Only `policy.enact` writes it, from a form's migration.
CREATE TABLE policy.legal (
  id text PRIMARY KEY,
  form text NOT NULL REFERENCES policy.form,
  key text NOT NULL CHECK (key ~ '^[a-z][a-z0-9-]*$'),
  grantee text NOT NULL CHECK (grantee IN ('person', 'root', 'every')),
  power text CHECK (power ~ '^[a-z][a-z-]*$'),
  scope text NOT NULL CHECK (scope = 'holder'),
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  "limit" cella.amount,
  says text NOT NULL CHECK (btrim(says) <> ''),
  source text NOT NULL CHECK (btrim(source) <> ''),
  "from" date NOT NULL DEFAULT '-infinity',
  until date,
  supersedes text UNIQUE REFERENCES policy.legal,
  UNIQUE (form, key),
  CHECK (id = form || ':' || key),
  CHECK (until IS NULL OR "from" < until)
);

-- The forms, their defaults, the wordings they were offered with and
-- their legal mandates are registries: a release writes them, and a
-- founding carries none of them, so a log folds into the forms as the
-- release it is migrated to offers them.
SELECT cella.lets_registry('policy.form');
SELECT cella.lets_registry('policy.default');
SELECT cella.lets_registry('policy.offering');
SELECT cella.lets_registry('policy.legal');

-- Enacts a legal mandate of a form, from the form's migration: a new row,
-- in force from the day it says or from the start, perhaps until a day
-- the law fixed, perhaps superseding a row of the same form from that
-- day, which must be after the day the row it supersedes is from. A row
-- of another form superseded, a row superseded twice or from a day not
-- after its own, is refused (SQLSTATE 09000). Returns its id.
CREATE FUNCTION policy.enact(
  form text, key text, grantee text, power text, scope text, says text, source text,
  "from" date DEFAULT NULL, until date DEFAULT NULL, supersedes text DEFAULT NULL,
  "limit" cella.amount DEFAULT NULL, currency text DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  made text := enact.form || ':' || enact.key;
  prior policy.legal;
BEGIN
  IF enact.supersedes IS NOT NULL THEN
    SELECT * INTO prior FROM policy.legal l WHERE l.id = enact.supersedes;
    IF prior.id IS NULL OR prior.form <> enact.form OR enact."from" IS NULL OR enact."from" <= prior."from" THEN
      RAISE EXCEPTION '% supersedes %, which is no legal mandate of % from before %: a law superseded is one of its form, from a day before the new one''s',
        made, enact.supersedes, enact.form, coalesce(enact."from"::text, 'no day')
        USING ERRCODE = 'triggered_action_exception';
    END IF;
  END IF;
  INSERT INTO policy.legal (id, form, key, grantee, power, scope, currency, "limit", says, source, "from", until, supersedes)
  VALUES (made, enact.form, enact.key, enact.grantee, enact.power, enact.scope, coalesce(enact.currency, cella.base()), enact."limit",
          enact.says, enact.source, coalesce(enact."from", '-infinity'), enact.until, enact.supersedes);
  RETURN made;
END
$$;

REVOKE EXECUTE ON FUNCTION policy.enact(text, text, text, text, text, text, text, date, date, text, cella.amount, text) FROM PUBLIC;

-- A policy's id is the action that adopted it: its motion and its number
-- there, `m-2026-013/1`.
CREATE TABLE policy.policy (
  id text PRIMARY KEY,
  circle text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('mandate', 'rule', 'procedure')),
  motion text NOT NULL,
  n integer NOT NULL CHECK (n > 0),
  -- What the motion adopted: the BLAKE3 of its wordings (`policy.hash`).
  hash bytea NOT NULL,
  adopted date NOT NULL,
  applies date NOT NULL,
  -- After the day it applies where its adoption sets it (`policy.adopt`
  -- refuses one that is not); the day a motion ends or replaces it, which
  -- may be that day.
  ends date CHECK (ends >= applies),
  replaces text UNIQUE REFERENCES policy.policy,
  -- The action that ended it, `m-2026-020/1`, if a motion did.
  ended_by text CHECK ((ended_by IS NULL) OR (ends IS NOT NULL)),
  -- The procedure by which alone it is replaced or ended, by its name as
  -- the motion feat names it, for a protected policy; the motion feat's
  -- guards hold a motion that changes it to that procedure or a stricter
  -- one.
  protected text CHECK (protected ~ '^[a-z][a-z-]*$'),
  -- The default policy it takes, worded and protected as that default
  -- read when it was adopted, if it takes one.
  takes text REFERENCES policy.default,
  UNIQUE (motion, n),
  CHECK (id = motion || '/' || n)
);

CREATE INDEX ON policy.policy (circle, kind);
CREATE INDEX ON policy.policy (takes);

-- What a policy says: its legal wording, which binds, each value marked
-- once as `{name: value}`, and perhaps a friendly one beside it, in
-- plain words, which never binds and marks none.
CREATE TABLE policy.wording (
  policy text PRIMARY KEY REFERENCES policy.policy,
  legal text NOT NULL,
  friendly text
);

-- Each value marked in a policy's legal wording, in the order it reads:
-- its name, its type, as written and typed, an amount's currency, and
-- which way is stricter, where it says. The feat that reads a kind of policy copies these into
-- its own typed rows at adoption.
CREATE TABLE policy.value (
  policy text NOT NULL REFERENCES policy.policy,
  n integer NOT NULL CHECK (n > 0),
  name text NOT NULL CHECK (name ~ '^[a-z][a-z0-9_]*$'),
  type text NOT NULL CHECK (type IN ('amount', 'share', 'day', 'number', 'role', 'power', 'text')),
  literal text NOT NULL,
  value jsonb NOT NULL,
  currency char(3) CHECK ((type = 'amount') = (currency IS NOT NULL)),
  stricter text CHECK (stricter IN ('more', 'less')),
  PRIMARY KEY (policy, name),
  UNIQUE (policy, n)
);

-- The org's legal form: that of the defaults its policies take, the
-- founding's guard holding them to the one it names, or null before a
-- founding. It runs as its owner, past the register's row-level
-- policies, which open `policy.policy` to members alone: the law a
-- legal mandate states is every reader's to know, signed in or not, as
-- `circle_person.lawful` reads it for them.
CREATE FUNCTION policy.founded() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT d.form FROM policy.policy p JOIN policy.default d ON d.id = p.takes
  ORDER BY p.adopted, p.id
  LIMIT 1;
END;
COMMENT ON FUNCTION policy.founded() IS 'audience: shared: the org''s legal form, which every reader reads, signed in or not, so a legal mandate the law gives them shows';
REVOKE EXECUTE ON FUNCTION policy.founded() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION policy.founded() TO cella_app, cella_guards;

-- The legal mandates of the org's form in force on a day: from that day
-- or before, not past the `until` the law fixed, and superseded by no row
-- from that day or before; a row granting nothing, a repeal, is none.
CREATE FUNCTION policy.law(day date) RETURNS SETOF policy.legal
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT l.* FROM policy.legal l
  WHERE l.form = policy.founded() AND l.power IS NOT NULL
    AND l."from" <= law.day AND (l.until IS NULL OR l.until > law.day)
    AND NOT EXISTS (SELECT FROM policy.legal s WHERE s.supersedes = l.id AND s."from" <= law.day)
  ORDER BY l.id;
END;

-- The values marked in a legal wording, in the order they read: `{rate:
-- 20 %}` is the value `rate`, written `20 %`. A value may say after a bar
-- which way is stricter, `{minimum: 20 | more is stricter}`: `said` is
-- what the bar says, and `stricter` is `more` or `less` where it says
-- so.
CREATE FUNCTION policy.marks(legal text) RETURNS TABLE (n integer, name text, literal text, said text, stricter text)
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  SELECT t.n::integer, t.m[1], btrim(t.m[2]), btrim(t.m[4]),
    CASE lower(regexp_replace(btrim(t.m[4]), '\s+', ' ', 'g'))
      WHEN 'more is stricter' THEN 'more'
      WHEN 'less is stricter' THEN 'less'
    END
  FROM regexp_matches(marks.legal, '\{\s*([a-z][a-z0-9_]*)\s*:([^{}|]*)(\|([^{}]*))?\}', 'g') WITH ORDINALITY AS t(m, n)
  ORDER BY t.n;
END;

-- A value's type and its typed value, from its name and how it is
-- written: `3 000 €` or `3 000 EUR` an amount in the minor units of its
-- currency, `€` the euro's sign and any other a code `cella.currency`
-- holds, parsed by string by its currency's exponent, past which a
-- decimal is refused, never rounded; `20 %` a share in percent,
-- `2026-01-01` or `1 January 2026` a day, `10` a number; a value named
-- `role` or `power`, or ending so (`payer_role`), a role or a power by
-- its id; the org's SIREN and capital (`particulars_siren`,
-- `particulars_capital`) text, as its papers print them; anything else
-- text. `currency` is an amount's, and null for any other value.
CREATE FUNCTION policy.typed(name text, literal text) RETURNS TABLE (type text, value jsonb, currency char(3))
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT x.type, x.value, x.currency
  FROM (SELECT translate(typed.literal, E' \u00A0\u202F', '') AS bare) b,
  LATERAL (
    SELECT substring(b.bare FROM '^([0-9]+(?:[.,][0-9]+)?)(?:€|[A-Z]{3})$') AS figure,
           CASE WHEN b.bare ~ '€$' THEN 'EUR' ELSE substring(b.bare FROM '([A-Z]{3})$') END AS code
  ) a,
  LATERAL (
    SELECT CASE
      WHEN typed.name ~ '(^|_)role$' THEN 'role'
      WHEN typed.name ~ '(^|_)power$' THEN 'power'
      WHEN typed.name IN ('particulars_siren', 'particulars_capital') THEN 'text'
      WHEN a.figure IS NOT NULL THEN 'amount'
      WHEN b.bare ~ '^[0-9]+([.,][0-9]+)?%$' THEN 'share'
      WHEN typed.literal ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN 'day'
      WHEN typed.literal ~* '^[0-9]{1,2} (january|february|march|april|may|june|july|august|september|october|november|december) [0-9]{4}$' THEN 'day'
      WHEN b.bare ~ '^-?[0-9]+([.,][0-9]+)?$' THEN 'number'
      ELSE 'text'
    END AS type
  ) k,
  LATERAL (SELECT EXISTS (SELECT FROM cella.currency c WHERE c.code = a.code) AS known) c,
  LATERAL (
    SELECT CASE WHEN k.type = 'amount' AND NOT c.known THEN 'text' ELSE k.type END AS type, CASE k.type
      WHEN 'amount' THEN CASE WHEN c.known THEN to_jsonb(cella.parse(replace(a.figure, ',', '.'), a.code)) ELSE to_jsonb(typed.literal) END
      WHEN 'share' THEN to_jsonb(replace(rtrim(b.bare, '%'), ',', '.')::numeric)
      WHEN 'number' THEN to_jsonb(replace(b.bare, ',', '.')::numeric)
      WHEN 'day' THEN to_jsonb(to_char(CASE WHEN typed.literal ~ '^[0-9]{4}-' THEN typed.literal::date
                                            ELSE to_date(typed.literal, 'FMDD FMMonth YYYY') END, 'YYYY-MM-DD'))
      ELSE to_jsonb(typed.literal)
    END AS value,
    CASE WHEN k.type = 'amount' AND c.known THEN a.code END::char(3) AS currency
  ) x;
END;

-- A legal wording as it reads, each mark replaced by its value as
-- written, without the way it says is stricter.
CREATE FUNCTION policy.sentence(legal text) RETURNS text
LANGUAGE sql IMMUTABLE
RETURN regexp_replace(legal, '\{\s*[a-z][a-z0-9_]*\s*:\s*([^{}|]*[^{}|[:space:]])\s*(\|[^{}]*)?\}', '\1', 'g');

-- What is wrong with a policy's wordings, or null: a legal wording says
-- something, marks each value once, by a name and with a value, and holds
-- no brace that is not a mark, and says which way is stricter, where it
-- says, as more or less; a friendly wording marks none, since only the
-- legal one binds and a value exists once.
CREATE FUNCTION policy.flaw(legal text, friendly text) RETURNS text
LANGUAGE sql IMMUTABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN coalesce(btrim(flaw.legal), '') = '' THEN 'a policy is a sentence: its legal wording says what binds'
    WHEN (SELECT m.name FROM policy.marks(flaw.legal) m GROUP BY m.name HAVING count(*) > 1 ORDER BY m.name LIMIT 1) IS NOT NULL
      THEN (SELECT m.name FROM policy.marks(flaw.legal) m GROUP BY m.name HAVING count(*) > 1 ORDER BY m.name LIMIT 1)
        || ' is marked twice: each value is marked once in its sentence'
    WHEN EXISTS (SELECT FROM policy.marks(flaw.legal) m WHERE m.literal = '')
      THEN (SELECT m.name FROM policy.marks(flaw.legal) m WHERE m.literal = '' ORDER BY m.n LIMIT 1) || ' is marked with no value'
    WHEN EXISTS (SELECT FROM policy.marks(flaw.legal) m WHERE m.said IS NOT NULL AND m.stricter IS NULL)
      THEN (SELECT m.name || ' says "' || m.said || '": a value says which way is stricter as "more is stricter" or "less is stricter"'
            FROM policy.marks(flaw.legal) m WHERE m.said IS NOT NULL AND m.stricter IS NULL ORDER BY m.n LIMIT 1)
    WHEN policy.sentence(flaw.legal) ~ '[{}]'
      THEN 'a brace in a policy marks a value, as {name: value}: "' || policy.sentence(flaw.legal) || '"'
    WHEN flaw.friendly ~ '[{}]' THEN 'a policy''s friendly wording marks no value: only its legal wording binds'
  END;
END;

-- What is wrong with a policy of a kind, or null: its wordings
-- (`policy.flaw`); a value of no order, a text, a role or a power, says
-- no way is stricter; and each ordered value of a rule, an amount, a
-- share, a day or a number, says which way is, so a rule that tightens
-- can be told from one that loosens.
CREATE FUNCTION policy.flaw(kind text, legal text, friendly text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(policy.flaw(flaw.legal, flaw.friendly), (
    SELECT CASE
      WHEN t.type IN ('text', 'role', 'power') THEN m.name || ' is ' || CASE t.type WHEN 'text' THEN 'text' ELSE 'a ' || t.type END
        || ', which has no order: only an amount, a share, a day or a number says which way is stricter'
      ELSE m.name || ' is ' || m.literal || ': a rule''s value says which way is stricter, as {'
        || m.name || ': ' || m.literal || ' | more is stricter}'
    END
    FROM policy.marks(flaw.legal) m, policy.typed(m.name, m.literal) t
    WHERE (t.type IN ('text', 'role', 'power') AND m.stricter IS NOT NULL)
       OR (flaw.kind = 'rule' AND t.type NOT IN ('text', 'role', 'power') AND m.stricter IS NULL)
    ORDER BY m.n
    LIMIT 1
  ));
END;

-- What a motion adopts of a policy: the BLAKE3 of its wordings, legal
-- and friendly, as a JSON array, the friendly wording trimmed and an
-- empty one none, as `policy.wording` keeps it. It is the one canonical
-- form: every caller hashes through it and trims nothing itself.
CREATE FUNCTION policy.hash(legal text, friendly text) RETURNS bytea
LANGUAGE sql IMMUTABLE
RETURN cella.digest(jsonb_build_array(legal, nullif(btrim(friendly), ''))::text);

-- Whether a default is open: a mandate whose legal wording marks no
-- grantee, no circle, role or circle's members, so the motion taking it
-- names whom it is granted to. Cella offers what no law prescribes so,
-- until an org template carries it.
CREATE FUNCTION policy.open(kind text, legal text) RETURNS boolean
LANGUAGE sql IMMUTABLE
RETURN open.kind = 'mandate' AND NOT EXISTS (SELECT FROM policy.marks(open.legal) m WHERE m.name IN ('circle', 'role', 'members'));

-- A mandate's wording from its power on, what an open default says and a
-- policy taking it says after the grantee it names: from the mark of its
-- power, or the whole wording where it marks none.
CREATE FUNCTION policy.predicate(legal text) RETURNS text
LANGUAGE sql IMMUTABLE
RETURN CASE WHEN strpos(predicate.legal, '{power:') > 0 THEN substr(predicate.legal, strpos(predicate.legal, '{power:')) ELSE predicate.legal END;

-- What a policy taking a default is held to: the hash of the default's
-- wordings, or, for an open default, of its wording from its power on,
-- as `policy.offer` keeps it, so a policy naming any grantee before the
-- same words takes it.
CREATE FUNCTION policy.offered_hash(kind text, legal text, friendly text) RETURNS bytea
LANGUAGE sql IMMUTABLE
RETURN CASE WHEN policy.open(offered_hash.kind, offered_hash.legal)
  THEN policy.hash(policy.predicate(offered_hash.legal), offered_hash.friendly)
  ELSE policy.hash(offered_hash.legal, offered_hash.friendly) END;

-- The policies of a circle in force on a day: applying from it or
-- before, and not ended by it.
CREATE FUNCTION policy.in_force(circle text, day date) RETURNS SETOF policy.policy
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT p.* FROM policy.policy p
  WHERE p.circle = in_force.circle AND p.applies <= in_force.day AND (p.ends IS NULL OR p.ends > in_force.day)
  ORDER BY p.applies, p.id;
END;

-- A policy's legal wording as it reads, for a guard to quote in the
-- reason it refuses: never a value to decide by, which a guard reads from
-- its own columns. It runs with its owner's rights, since the guards role
-- reads no wording, and no role calls it: who may read a policy is the
-- circles' to say, so it is quoted through core's graft joining them to
-- the register, `circle_policy.says`.
CREATE FUNCTION policy.says(ref text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
RETURN (SELECT policy.sentence(w.legal) FROM policy.wording w WHERE w.policy = says.ref);

-- Offers a default policy of a form, from the form's migration: a new one
-- after the form's others, in force from the start unless it says a day,
-- or the same one on a new wording, which a later release of cella ships
-- from the day it says and no policy follows by itself; a default whose
-- wording, kind, protection or source changes is reviewed anew. Each wording, kind and protection it
-- is offered with is kept, by that day (`policy.offering`). A flawed
-- wording for its kind, or a default offered anew with no day after its
-- newest wording's, is refused (SQLSTATE 09000). Returns its id.
CREATE FUNCTION policy.offer(
  form text, key text, kind text, legal text, friendly text, protected text, source text, since date DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  made text := offer.form || ':' || offer.key;
  wrong text := policy.flaw(offer.kind, offer.legal, offer.friendly);
  newest policy.offering;
  since date;
BEGIN
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%: %', made, wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT * INTO newest FROM policy.offering o WHERE o.id = made ORDER BY o.since DESC LIMIT 1;
  IF newest.id IS NULL THEN
    since := coalesce(offer.since, '-infinity');
  ELSIF newest.hash <> policy.offered_hash(offer.kind, offer.legal, offer.friendly) OR newest.kind <> offer.kind
     OR newest.protected IS DISTINCT FROM offer.protected THEN
    IF offer.since IS NULL OR offer.since <= newest.since THEN
      RAISE EXCEPTION '% is offered anew from %, not after %, the day its newest wording is from: a default offered anew says a later day',
        made, coalesce(offer.since::text, 'no day'), newest.since::text
        USING ERRCODE = 'triggered_action_exception';
    END IF;
    since := offer.since;
  END IF;
  INSERT INTO policy.default AS d (id, form, key, n, kind, legal, friendly, hash, protected, source)
  VALUES (made, offer.form, offer.key,
          coalesce((SELECT max(o.n) FROM policy.default o WHERE o.form = offer.form), 0) + 1,
          offer.kind, offer.legal, nullif(btrim(offer.friendly), ''),
          policy.offered_hash(offer.kind, offer.legal, offer.friendly), offer.protected, offer.source)
  ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, legal = excluded.legal, friendly = excluded.friendly,
    hash = excluded.hash, protected = excluded.protected, source = excluded.source,
    reviewed = CASE WHEN d.hash = excluded.hash AND d.kind = excluded.kind
      AND d.protected IS NOT DISTINCT FROM excluded.protected AND d.source IS NOT DISTINCT FROM excluded.source
      THEN d.reviewed END;
  IF since IS NOT NULL THEN
    INSERT INTO policy.offering (id, since, kind, legal, friendly, hash, protected)
    VALUES (made, since, offer.kind, offer.legal, nullif(btrim(offer.friendly), ''),
            policy.offered_hash(offer.kind, offer.legal, offer.friendly), offer.protected);
  END IF;
  RETURN made;
END
$$;

-- What keeps a policy from taking a default, or null: the default is
-- one the register offers, and the policy is of the kind, worded, by the
-- hash of its wordings, or of its wording from its power on where the
-- default is open (`policy.offered_hash`), and protected as the default's
-- wording in force on the verdict date is, so a fold judges an adoption
-- by the wording it took when it was carried. A guard may call it: it
-- reads no default's wording.
CREATE FUNCTION policy.takes_flaw(takes text, kind text, legal text, friendly text, protected text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN takes_flaw.takes IS NULL THEN NULL
    WHEN d.id IS NULL THEN 'no legal form offers a default ' || takes_flaw.takes
    WHEN o.id IS NULL THEN d.id || ' is offered from ' || d.since::text || ', after '
      || to_char(cella.verdict_date(), 'YYYY-MM-DD') || ': a policy takes a default only once it is offered'
    WHEN o.kind <> takes_flaw.kind THEN d.id || ' is a ' || o.kind || ', not a ' || coalesce(takes_flaw.kind, 'policy of no kind')
    WHEN o.hash NOT IN (policy.hash(takes_flaw.legal, takes_flaw.friendly),
                        policy.hash(policy.predicate(takes_flaw.legal), takes_flaw.friendly))
      THEN 'a policy takes ' || d.id || ' worded as it reads: one worded otherwise takes no default'
    WHEN o.protected IS DISTINCT FROM nullif(takes_flaw.protected, '')
      THEN d.id || CASE WHEN o.protected IS NULL THEN ' is protected by no procedure'
                        ELSE ' is protected by ' || o.protected END
        || ': a policy takes it protected as it is'
  END
  FROM (SELECT 1) one
  LEFT JOIN (SELECT x.id, min(x.since) AS since FROM policy.offering x WHERE x.id = takes_flaw.takes GROUP BY x.id) d ON true
  LEFT JOIN LATERAL (
    SELECT x.id, x.kind, x.hash, x.protected FROM policy.offering x
    WHERE x.id = takes_flaw.takes AND x.since <= cella.verdict_date()
    ORDER BY x.since DESC LIMIT 1
  ) o ON true;
END;

-- Where each default of a form stands in a circle on a day, for each
-- form the circle took any default of, in the form's order: `taken`, a
-- policy in force takes it as it reads; `updated`, a policy in force takes
-- it as it read before cella changed it; `left`, the last policy that
-- took it ended, by the motion's action that replaced it with a policy
-- taking none or that ended it, `left_by`, on `left_on`; `lapsed`, the
-- last policy that took it ended by its own until, on `left_on`, and no
-- motion left it; `not taken`, no policy of the circle took it.
CREATE FUNCTION policy.standing(circle text, day date) RETURNS TABLE (
  id text, form text, form_label text, kind text, sentence text, source text, reviewed date,
  standing text, policy text, left_by text, left_on date
)
LANGUAGE sql STABLE
BEGIN ATOMIC
  WITH took AS (
    SELECT DISTINCT ON (p.takes) p.*,
      CASE WHEN p.ends <= standing.day
        THEN coalesce(p.ended_by, (SELECT r.id FROM policy.policy r WHERE r.replaces = p.id)) END AS left_by
    FROM policy.policy p
    WHERE p.circle = standing.circle AND p.takes IS NOT NULL AND p.applies <= standing.day
    ORDER BY p.takes, p.applies DESC, p.id DESC
  )
  SELECT d.id, f.id, f.label || ', ' || f.region, d.kind, policy.sentence(d.legal), d.source, d.reviewed,
    CASE
      WHEN t.id IS NULL THEN 'not taken'
      WHEN t.ends <= standing.day AND t.left_by IS NULL THEN 'lapsed'
      WHEN t.ends <= standing.day THEN 'left'
      WHEN d.hash NOT IN (t.hash, policy.hash(policy.predicate(w.legal), w.friendly))
        OR t.protected IS DISTINCT FROM d.protected THEN 'updated'
      ELSE 'taken'
    END,
    t.id,
    t.left_by,
    CASE WHEN t.ends <= standing.day THEN t.ends END
  FROM policy.form f
  JOIN policy.default d ON d.form = f.id
  LEFT JOIN took t ON t.takes = d.id
  LEFT JOIN policy.wording w ON w.policy = t.id
  WHERE f.id IN (SELECT o.form FROM took k JOIN policy.default o ON o.id = k.takes)
  ORDER BY f.id, d.n;
END;

-- The defaults a motion left, by its actions: each policy taking a
-- default that one of them ended, or replaced with a policy taking none,
-- with the action that did.
CREATE FUNCTION policy.left_by(motion text) RETURNS TABLE (
  id text, form_label text, sentence text, policy text, action text
)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT d.id, f.label || ', ' || f.region, policy.sentence(d.legal), p.id, coalesce(r.id, p.ended_by)
  FROM policy.policy p
  JOIN policy.default d ON d.id = p.takes
  JOIN policy.form f ON f.id = d.form
  LEFT JOIN policy.policy r ON r.replaces = p.id
  WHERE (r.motion = left_by.motion AND r.takes IS DISTINCT FROM p.takes)
     OR (r.id IS NULL AND split_part(p.ended_by, '/', 1) = left_by.motion)
  ORDER BY coalesce(r.n, split_part(p.ended_by, '/', 2)::integer);
END;


-- Adopts a policy, inside the write of the action that adopts it: its
-- wordings, its values as its legal wording marks them, from the day it
-- applies, perhaps until a day, perhaps replacing a policy of the same
-- circle and kind, which ends the day this one applies, perhaps
-- protected by the procedure that alone changes it, perhaps taking a
-- default. A flawed wording, an end not after the day it applies, since
-- it binds until the day before it ends (`policy.in_force`), a
-- replacement of a policy not in force there, a default it is not worded
-- and protected as, or one a policy in force it does not replace takes
-- already, but an open default, which a policy takes for each grantee it
-- names, is refused (SQLSTATE 09000). It
-- runs with its owner's rights, since nothing else writes the register,
-- and only the app may call it; the notary's trigger refuses its rows
-- outside a write.
CREATE FUNCTION policy.adopt(
  circle text, kind text, legal text, friendly text, motion text, n integer,
  applies date, until date, replaces text, protected text DEFAULT NULL, takes text DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  made text := adopt.motion || '/' || adopt.n;
  wrong text := coalesce(policy.flaw(adopt.kind, adopt.legal, adopt.friendly),
    policy.takes_flaw(adopt.takes, adopt.kind, adopt.legal, adopt.friendly, adopt.protected));
  taken text;
  prior policy.policy;
BEGIN
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF EXISTS (SELECT FROM policy.policy p WHERE p.id = made) THEN
    RAISE EXCEPTION '% is adopted already', made USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF adopt.until <= adopt.applies THEN
    RAISE EXCEPTION '% would end on %, not after %, the day it applies: a policy ends after the day it applies',
      made, to_char(adopt.until, 'YYYY-MM-DD'), to_char(adopt.applies, 'YYYY-MM-DD')
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF adopt.replaces IS NOT NULL THEN
    SELECT * INTO prior FROM policy.policy p WHERE p.id = adopt.replaces;
    IF prior.id IS NULL OR prior.circle <> adopt.circle OR prior.kind <> adopt.kind
      OR prior.applies > adopt.applies OR (prior.ends IS NOT NULL AND prior.ends <= adopt.applies) THEN
      RAISE EXCEPTION '% replaces no % of % in force on %', made, adopt.kind, adopt.circle, adopt.applies
        USING ERRCODE = 'triggered_action_exception';
    END IF;
    UPDATE policy.policy p SET ends = adopt.applies WHERE p.id = adopt.replaces;
  END IF;
  SELECT f.id INTO taken FROM policy.in_force(adopt.circle, adopt.applies) f
  WHERE f.takes = adopt.takes AND f.id IS DISTINCT FROM adopt.replaces
    AND NOT EXISTS (SELECT FROM policy.default d WHERE d.id = adopt.takes AND policy.open(d.kind, d.legal));
  IF taken IS NOT NULL THEN
    RAISE EXCEPTION '% takes % already: a policy taking it again replaces that one', taken, adopt.takes
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  INSERT INTO policy.policy (id, circle, kind, motion, n, hash, adopted, applies, ends, replaces, protected, takes)
  VALUES (made, adopt.circle, adopt.kind, adopt.motion, adopt.n, policy.hash(adopt.legal, adopt.friendly),
          cella.verdict_date(), adopt.applies, adopt.until, adopt.replaces, adopt.protected, adopt.takes);
  INSERT INTO policy.wording (policy, legal, friendly) VALUES (made, adopt.legal, nullif(btrim(adopt.friendly), ''));
  INSERT INTO policy.value (policy, n, name, type, literal, value, currency, stricter)
  SELECT made, m.n, m.name, t.type, m.literal, t.value, t.currency, m.stricter
  FROM policy.marks(adopt.legal) m, policy.typed(m.name, m.literal) t;
  RETURN made;
END
$$;

-- Ends a policy on the verdict date, inside the write of the action that
-- ends it, `by_motion`'s action `by_n`, which it records. A policy not in force
-- on the verdict date is refused (SQLSTATE 09000). It runs with its
-- owner's rights, as `policy.adopt` does, and only the app may call it.
CREATE FUNCTION policy.end(ref text, by_motion text, by_n integer) RETURNS date
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  ended date;
BEGIN
  UPDATE policy.policy p SET ends = cella.verdict_date(), ended_by = by_motion || '/' || by_n
  WHERE p.id = ref AND p.applies <= cella.verdict_date() AND (p.ends IS NULL OR p.ends > cella.verdict_date())
  RETURNING p.ends INTO ended;
  IF ended IS NULL THEN
    RAISE EXCEPTION '% is no policy in force on %', ref, cella.verdict_date()
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN ended;
END
$$;

REVOKE EXECUTE ON FUNCTION policy.adopt(text, text, text, text, text, integer, date, date, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION policy.adopt(text, text, text, text, text, integer, date, date, text, text, text) TO cella_app;
REVOKE EXECUTE ON FUNCTION policy.end(text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION policy.end(text, text, integer) TO cella_app;

GRANT USAGE ON SCHEMA policy TO cella_app, cella_guards;
GRANT SELECT ON policy.policy, policy.value TO cella_app, cella_guards;
GRANT SELECT ON policy.wording TO cella_app;
REVOKE EXECUTE ON FUNCTION policy.says(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION policy.offer(text, text, text, text, text, text, text, date) FROM PUBLIC;

-- The forms, their defaults and the wordings they were offered with: the
-- app reads them whole; the guards role all but their wordings, as it
-- reads no policy's.
GRANT SELECT ON policy.form, policy.default, policy.offering TO cella_app;
GRANT SELECT ON policy.form TO cella_guards;
-- The legal mandates bind as the law: both roles read them whole.
GRANT SELECT ON policy.legal TO cella_app, cella_guards;
GRANT SELECT (id, form, key, n, kind, hash, protected, source, reviewed) ON policy.default TO cella_guards;
GRANT SELECT (id, since, kind, hash, protected) ON policy.offering TO cella_guards;
