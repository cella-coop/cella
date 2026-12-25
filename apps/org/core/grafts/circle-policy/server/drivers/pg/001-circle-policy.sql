-- circle-policy, core's graft joining the circles to the policy register:
-- a mandate, a right, open books' disclosure values, the publication and
-- the coop's particulars are each a policy's, a sentence a circle adopted by motion. Their
-- values are read here from the register, by its values, never its
-- wording, and issued by the circles' writes as the policy is adopted
-- (`circle.issue`, `circle.give`, `circle.disclose`, `circle.publish`,
-- `circle.particularise`),
-- and revoked as it ends or is replaced (`circle.withdraw`), in the same
-- write. Neither feat knows the other; this schema holds what reads both.

CREATE SCHEMA circle_policy;

-- A batch's slices as its policy marks them, `{slices: membership,
-- contact}`: each schema named, trimmed, in the order written.
CREATE FUNCTION circle_policy.slices_of(literal text) RETURNS text[]
LANGUAGE sql IMMUTABLE
RETURN ARRAY(SELECT btrim(x) FROM unnest(string_to_array(literal, ',')) WITH ORDINALITY AS t(x, n) WHERE btrim(x) <> '' ORDER BY n);

-- What is wrong with a mandate's values, by name as written (`{"role":
-- "finance", "power": "pay-supplier", "limit": "3 000 €"}`), or null: it
-- marks one grantee, a role this feat has, a circle it has, a role every
-- circle has (`*`) marked with a circle, that role as it is held in that
-- circle, or the members of a circle it has or of every circle
-- (`{members: web}`, `{members: every}`), never a person nor a right,
-- nor `person`, the grantee no circle holds, whose mandates are the
-- law's, a power in lower case, at
-- most a limit or a budget, each an amount, a budget with its period,
-- perhaps a procedure by name, perhaps a scope, a circle it has, `own`,
-- `held` or `holder`, `holder` never on a circle as a whole, for `import` perhaps a batch, its key in 64 hex digits, its
-- source and the slices it writes, each a schema the scope has, all three
-- or none, and nothing else.
CREATE FUNCTION circle_policy.mandate_flaw(marked jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN marked ? 'person'
      THEN 'a person holds no mandate: a mandate names the role they hold, as {role: finance}, the members of a circle they are a member of, as {members: web}, or a circle, as {circle: ag}'
    WHEN marked ? 'right' THEN 'a right is no mandate: it is a policy of its own kind, which the legal form gives'
    WHEN x.other IS NOT NULL THEN 'a mandate marks its role, members or circle, power, limit, budget, per, procedure, scope, key, source and slices, not ' || x.other
    WHEN num_nonnulls(v.role, v.circle, v.members_of) = 0
      THEN 'a mandate policy names its grantee, a role, as {role: finance}, the members of a circle, as {members: web}, or of every circle, as {members: every}, or a circle, as {circle: ag}, or a role every circle has in one circle, as {role: lead} and {circle: web}'
    WHEN 'person' IN (btrim(v.role), btrim(v.circle))
      THEN 'person, the grantee no circle holds, holds only what the law gives a person over their own, which the jurisdiction pack grants: a mandate the coop grants names a role, as {role: finance}, the members of a circle, as {members: web}, or a circle, as {circle: ag}'
    WHEN v.members_of IS NOT NULL AND num_nonnulls(v.role, v.circle) > 0
      THEN 'a mandate has one grantee: the members of a circle, as {members: web}, name no role and no circle beside them'
    WHEN v.members_of IS NOT NULL AND NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = circle.members_of(CASE btrim(v.members_of) WHEN 'every' THEN '*' ELSE btrim(v.members_of) END) AND g.kind = 'members')
      THEN 'no circle ' || v.members_of || ' whose members a mandate is granted to: name a circle, as {members: web}, or every circle, as {members: every}'
    WHEN v.role IS NOT NULL AND NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = v.role AND g.kind = 'role') THEN 'no role ' || v.role
    WHEN v.circle IS NOT NULL AND NOT EXISTS (SELECT FROM circle.grantee g WHERE g.id = v.circle AND g.kind = 'circle') THEN 'no circle ' || v.circle
    WHEN v.role IS NOT NULL AND v.circle IS NOT NULL
      AND NOT EXISTS (SELECT FROM circle.grantee g WHERE g.kind = 'circle_role' AND g.circle = v.circle AND g.role = v.role)
      THEN 'a mandate has one grantee: a role and a circle mark a role every circle has, as held in that circle, and ' || v.role || ' is one circle''s; mark the role or the circle alone'
    WHEN coalesce(v.power, '') !~ '^[a-z][a-z-]*$' THEN 'a mandate names its power in lower case, as {power: approve-time}'
    WHEN v."limit" IS NOT NULL AND v.budget IS NOT NULL THEN 'a mandate caps by a limit per write or by a budget, not both'
    WHEN v."limit" IS NOT NULL AND (SELECT t.type FROM policy.typed('limit', v."limit") t) <> 'amount'
      THEN 'a limit is an amount, as 3 000 €, not ' || v."limit"
    WHEN v."limit" IS NOT NULL AND (SELECT t.currency FROM policy.typed('limit', v."limit") t) <> cella.base()
      THEN 'a limit is in the coop''s base currency, ' || cella.base() || ', which every write it caps is in, not ' || v."limit"
    WHEN v.budget IS NOT NULL AND (SELECT t.type FROM policy.typed('budget', v.budget) t) <> 'amount'
      THEN 'a budget is an amount, as 1 000 €, not ' || v.budget
    WHEN v.budget IS NOT NULL AND (SELECT t.currency FROM policy.typed('budget', v.budget) t) <> cella.base()
      THEN 'a budget is in the coop''s base currency, ' || cella.base() || ', which every write it caps is in, not ' || v.budget
    WHEN (v.budget IS NULL) <> (v.per IS NULL) OR v.per NOT IN ('month', 'year') THEN 'a budget runs per month or per year'
    WHEN v.procedure IS NOT NULL AND btrim(v.procedure) !~ '^[a-z][a-z-]*$'
      THEN 'a mandate names its procedure in lower case, as {procedure: ordinary}, not ' || v.procedure
    WHEN v.scope IS NOT NULL AND btrim(v.scope) NOT IN ('own', 'held', 'holder')
      AND NOT EXISTS (SELECT FROM circle.circle c WHERE c.id = btrim(v.scope))
      THEN 'a mandate''s scope is a circle, as {scope: web}, or its holder''s own circle, as {scope: own}, or the record they hold the role for, as {scope: held}, or its holder''s own records, as {scope: holder}, not ' || v.scope
    WHEN btrim(v.scope) = 'holder' AND v.circle IS NOT NULL AND v.role IS NULL
      THEN 'a mandate on a circle as a whole is used by its motions and has no holder of its own: {scope: holder} is for a role''s or a circle''s members'' mandate, each holder''s alone'
    WHEN num_nonnulls(v.key, v.source, v.slices) BETWEEN 1 AND 2
      THEN 'a batch mandate marks its key, its source and its slices together, as {key: 3b6a…}, {source: members.csv} and {slices: membership}'
    WHEN v.key IS NOT NULL AND v.power <> 'import' THEN 'only a mandate for import is scoped to a batch, not one for ' || v.power
    WHEN v.key IS NOT NULL AND btrim(v.key) !~ '^[0-9a-f]{64}$' THEN 'an import key is the public half of an Ed25519 key in 64 hex digits, not ' || v.key
    WHEN v.source IS NOT NULL AND btrim(v.source) = '' THEN 'a batch names its source, the file, the sheet or the tool it comes from'
    WHEN v.slices IS NOT NULL AND cardinality(circle_policy.slices_of(v.slices)) = 0
      THEN 'a batch names the slices it writes, as {slices: membership, contact}'
    WHEN s.unknown IS NOT NULL THEN 'a batch writes the slices the scope has, by their schemas, as {slices: membership}, not ' || s.unknown
  END
  FROM (
    SELECT marked ->> 'role' AS role, marked ->> 'circle' AS circle, marked ->> 'members' AS members_of, marked ->> 'power' AS power,
           marked ->> 'limit' AS "limit", marked ->> 'budget' AS budget, marked ->> 'per' AS per,
           marked ->> 'procedure' AS procedure, marked ->> 'scope' AS scope,
           marked ->> 'key' AS key, marked ->> 'source' AS source, marked ->> 'slices' AS slices
  ) v,
  LATERAL (
    SELECT (SELECT x FROM unnest(circle_policy.slices_of(v.slices)) x
            WHERE NOT EXISTS (SELECT FROM cella.state t WHERE t.schema = x) ORDER BY x LIMIT 1) AS unknown
  ) s,
  LATERAL (
    SELECT (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k NOT IN ('role', 'circle', 'members', 'power', 'limit', 'budget', 'per', 'procedure', 'scope', 'key', 'source', 'slices') ORDER BY k LIMIT 1) AS other
  ) x;
END;

-- What is wrong with a right's values, or null: it marks the people it is
-- given to, every person, member or employee, a power in lower case,
-- perhaps a limit, an amount, and nothing else.
CREATE FUNCTION circle_policy.right_flaw(marked jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.other IS NOT NULL THEN 'a right marks its right, power and limit, not ' || x.other
    WHEN v."right" IS NULL THEN 'a right policy names who it is given to, as {right: member}'
    WHEN v."right" NOT IN ('person', 'member', 'employee')
      THEN 'a right is given to every person, member or employee, as {right: member}, not ' || v."right"
    WHEN coalesce(v.power, '') !~ '^[a-z][a-z-]*$' THEN 'a right names its power in lower case, as {power: log-time}'
    WHEN v."limit" IS NOT NULL AND (SELECT t.type FROM policy.typed('limit', v."limit") t) <> 'amount'
      THEN 'a limit is an amount, as 3 000 €, not ' || v."limit"
    WHEN v."limit" IS NOT NULL AND (SELECT t.currency FROM policy.typed('limit', v."limit") t) <> cella.base()
      THEN 'a limit is in the coop''s base currency, ' || cella.base() || ', which every write it caps is in, not ' || v."limit"
  END
  FROM (
    SELECT marked ->> 'right' AS "right", marked ->> 'power' AS power, marked ->> 'limit' AS "limit"
  ) v,
  LATERAL (
    SELECT (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k NOT IN ('right', 'power', 'limit') ORDER BY k LIMIT 1) AS other
  ) x;
END;

-- A mandate or right policy's values as the register types them: its
-- grantee, the role or the circle it marks, the circle's role where it
-- marks both (`circle.circle_role`), or the members of the circle it
-- marks so, every circle's for `every` (`circle.members_of`), or its right, its power, its
-- limit or budget in the minor units of its currency and its period, its
-- procedure, its scope, its days, and the currency its limit or budget is
-- written in, null where it marks neither.
-- A limit and a budget are in the base, which `circle_policy`'s guards
-- hold them to, so the one currency it reads of them is that one.
CREATE FUNCTION circle_policy.mandated(ref text) RETURNS TABLE (
  grantee text, "right" text, power text, "limit" bigint, budget bigint, per text, procedure text, scope text, "from" date, until date,
  currency char(3)
)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(circle.members_of(CASE max(btrim(v.value #>> '{}')) FILTER (WHERE v.name = 'members') WHEN 'every' THEN '*'
                    ELSE max(btrim(v.value #>> '{}')) FILTER (WHERE v.name = 'members') END),
                  circle.circle_role(max(v.value #>> '{}') FILTER (WHERE v.name = 'circle'), max(v.value #>> '{}') FILTER (WHERE v.name = 'role')),
                  max(v.value #>> '{}') FILTER (WHERE v.name = 'role'), max(v.value #>> '{}') FILTER (WHERE v.name = 'circle')),
         max(v.value #>> '{}') FILTER (WHERE v.name = 'right'),
         max(v.value #>> '{}') FILTER (WHERE v.name = 'power'),
         max((v.value #>> '{}')::bigint) FILTER (WHERE v.name = 'limit' AND v.type = 'amount'),
         max((v.value #>> '{}')::bigint) FILTER (WHERE v.name = 'budget' AND v.type = 'amount'),
         max(v.value #>> '{}') FILTER (WHERE v.name = 'per'),
         max(btrim(v.value #>> '{}')) FILTER (WHERE v.name = 'procedure'),
         max(btrim(v.value #>> '{}')) FILTER (WHERE v.name = 'scope'),
         p.applies, p.ends,
         max(v.currency) FILTER (WHERE v.name IN ('limit', 'budget') AND v.type = 'amount')
  FROM policy.policy p
  LEFT JOIN policy.value v ON v.policy = p.id
  WHERE p.id = mandated.ref AND p.kind IN ('mandate', 'right')
  GROUP BY p.id, p.applies, p.ends;
END;

-- A batch mandate policy's terms as it marks them: its import key in
-- its 32 bytes, its source and its slices (`circle_policy.slices_of`);
-- none for a policy marking no key.
CREATE FUNCTION circle_policy.batch_of(ref text) RETURNS TABLE (key bytea, source text, slices text[])
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT decode(btrim(k.literal), 'hex'), btrim(s.literal), circle_policy.slices_of(l.literal)
  FROM policy.value k
  JOIN policy.value s ON s.policy = k.policy AND s.name = 'source'
  JOIN policy.value l ON l.policy = k.policy AND l.name = 'slices'
  WHERE k.policy = batch_of.ref AND k.name = 'key';
END;

-- The mandate a mandate policy is issued under, or null: its values'
-- parent (`circle.parent_for`), issued by the circle that adopted it from
-- the day it applies, besides itself and the policy it replaces.
CREATE FUNCTION circle_policy.parent_of(ref text) RETURNS bigint
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT circle.parent_for(p.circle, v.power, v.grantee, cella.amount(v."limit"), cella.amount(v.budget), v.per, v.scope, p.applies, v.until, ARRAY[p.id, p.replaces])
  FROM policy.policy p
  CROSS JOIN circle_policy.mandated(parent_of.ref) v
  WHERE p.id = parent_of.ref;
END;

-- A disclosure value's mark, by its name: the counted view it is for,
-- `<schema>.<view>`, '' where it is for every view, and the value,
-- `contributors`, `largest` or `two`; null for a name that is none.
-- A view's is its schema and name joined by two underscores between
-- `disclosure_` and the value: `disclosure_payslip__months_two`.
CREATE FUNCTION circle_policy.disclosure_mark(name text) RETURNS text[]
LANGUAGE sql IMMUTABLE
RETURN (SELECT CASE WHEN m IS NOT NULL THEN ARRAY[coalesce(m[1] || '.' || m[2], ''), m[3]] END
        FROM regexp_match(name, '^disclosure_(?:([a-z][a-z0-9_]*)__([a-z][a-z0-9_]*)_)?(contributors|largest|two)$') m);

-- What is wrong with open books' disclosure rule, by its marks as
-- written, each name with its literal and the way it says is stricter
-- (`{"disclosure_contributors": {"literal": "5", "stricter": "more"}}`),
-- and the circle adopting it, or null: null too for a rule marking no
-- disclosure value. It is the assembly's, and marks one set of values or
-- more (`circle_policy.disclosure_mark`), those for every counted view
-- or one view's, all three of each: the fewest people a total may count,
-- a whole number from 1 to 200, more stricter; the most one may put in,
-- a share from 20 % to 100 %, and the most two may, from 40 % to 100 %
-- and no less than one's, each less stricter; and nothing else.
CREATE FUNCTION circle_policy.disclosure_flaw(marks jsonb, issuer text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT EXISTS (SELECT FROM jsonb_object_keys(coalesce(marks, '{}')) k WHERE k LIKE 'disclosure\_%') THEN NULL
    WHEN issuer IS DISTINCT FROM circle.assembly()
      THEN 'open books'' disclosure rule is the assembly''s: only a motion of the assembly adopts it'
    ELSE (
      SELECT x.f FROM (
        SELECT 0 AS o, k AS at,
               'a disclosure rule marks disclosure_contributors, disclosure_largest and disclosure_two, or the same of one counted view, as disclosure_payslip__months_contributors, and nothing else, not ' || k AS f
        FROM jsonb_object_keys(marks) k
        WHERE circle_policy.disclosure_mark(k) IS NULL
        UNION ALL
        SELECT 1, g.view, CASE
          WHEN NOT (marks ? n.c AND marks ? n.l AND marks ? n.t)
            THEN 'a disclosure rule marks all three of ' || n.c || ', ' || n.l || ' and ' || n.t
          WHEN v.contributors IS NULL OR v.contributors <> trunc(v.contributors) OR v.contributors NOT BETWEEN 1 AND 200
            THEN n.c || ' is the fewest people a total may count, a whole number from 1 to 200, as 5, not ' || (marks -> n.c ->> 'literal')
          WHEN marks -> n.c ->> 'stricter' IS DISTINCT FROM 'more'
            THEN 'more people is stricter: {' || n.c || ': ' || (marks -> n.c ->> 'literal') || ' | more is stricter}'
          WHEN v.largest IS NULL OR v.largest NOT BETWEEN 20 AND 100
            THEN n.l || ' is the most of a total one person may put in, a share from 20 % to 100 %, as 50 %, not ' || (marks -> n.l ->> 'literal')
          WHEN marks -> n.l ->> 'stricter' IS DISTINCT FROM 'less'
            THEN 'a smaller share is stricter: {' || n.l || ': ' || (marks -> n.l ->> 'literal') || ' | less is stricter}'
          WHEN v.two IS NULL OR v.two NOT BETWEEN 40 AND 100
            THEN n.t || ' is the most of a total two people may put in, a share from 40 % to 100 %, as 80 %, not ' || (marks -> n.t ->> 'literal')
          WHEN marks -> n.t ->> 'stricter' IS DISTINCT FROM 'less'
            THEN 'a smaller share is stricter: {' || n.t || ': ' || (marks -> n.t ->> 'literal') || ' | less is stricter}'
          WHEN v.two < v.largest
            THEN 'two people put in at least what one does: ' || n.t || ', ' || (marks -> n.t ->> 'literal')
              || ', is no less than ' || n.l || ', ' || (marks -> n.l ->> 'literal')
        END
        FROM (SELECT DISTINCT (circle_policy.disclosure_mark(k))[1] AS view FROM jsonb_object_keys(marks) k
              WHERE circle_policy.disclosure_mark(k) IS NOT NULL) g
        CROSS JOIN LATERAL (SELECT 'disclosure_' || CASE g.view WHEN '' THEN '' ELSE replace(g.view, '.', '__') || '_' END AS pre) p
        CROSS JOIN LATERAL (SELECT p.pre || 'contributors' AS c, p.pre || 'largest' AS l, p.pre || 'two' AS t) n
        CROSS JOIN LATERAL (
          SELECT (SELECT (y.value #>> '{}')::numeric FROM policy.typed(n.c, marks -> n.c ->> 'literal') y WHERE y.type = 'number') AS contributors,
                 (SELECT (y.value #>> '{}')::numeric FROM policy.typed(n.l, marks -> n.l ->> 'literal') y WHERE y.type = 'share') AS largest,
                 (SELECT (y.value #>> '{}')::numeric FROM policy.typed(n.t, marks -> n.t ->> 'literal') y WHERE y.type = 'share') AS two
        ) v
      ) x
      WHERE x.f IS NOT NULL
      ORDER BY x.o, x.at
      LIMIT 1
    )
  END;
END;

-- A policy's marks as `circle_policy.disclosure_flaw` reads them, from the
-- register.
CREATE FUNCTION circle_policy.marks_of(ref text) RETURNS jsonb
LANGUAGE sql STABLE
RETURN (SELECT jsonb_object_agg(v.name, jsonb_build_object('literal', v.literal, 'stricter', v.stricter))
        FROM policy.value v WHERE v.policy = ref);

-- A disclosure rule's values as the register types them, and its days:
-- those for every view, null where it marks none, and each view's,
-- `views`, by `<schema>.<view>`; no row for a policy that marks none.
CREATE FUNCTION circle_policy.disclosure_of(ref text) RETURNS TABLE (contributors integer, largest numeric, two numeric, views jsonb, "from" date, until date)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT (w.every ->> 'contributors')::integer, (w.every ->> 'largest')::numeric, (w.every ->> 'two')::numeric, w.views,
         p.applies, p.ends
  FROM policy.policy p
  CROSS JOIN LATERAL (
    SELECT (array_agg(g.values) FILTER (WHERE g.view = ''))[1] AS every,
           coalesce(jsonb_object_agg(g.view, g.values) FILTER (WHERE g.view <> ''), '{}') AS views,
           count(*) AS sets
    FROM (
      SELECT k.m[1] AS view, jsonb_object_agg(k.m[2], (v.value #>> '{}')::numeric) AS values
      FROM policy.value v
      CROSS JOIN LATERAL (SELECT circle_policy.disclosure_mark(v.name) AS m) k
      WHERE v.policy = p.id AND v.type IN ('number', 'share') AND k.m IS NOT NULL
      GROUP BY k.m[1]
    ) g
  ) w
  WHERE p.id = disclosure_of.ref AND p.kind = 'rule' AND w.sets > 0;
END;

-- Copies open books' disclosure rule into `circle.disclosure` and
-- `circle.disclosure_view` in the write that adopts it
-- (`circle.disclose`). Returns the row it made, or
-- null for a policy that marks no disclosure value; a rule whose values
-- are unsound, or whose days meet another's it does not replace
-- (`circle.overlap_flaw`), is refused (SQLSTATE 09000).
CREATE FUNCTION circle_policy.disclosure_from(ref text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  wrong text;
  made bigint;
BEGIN
  IF NOT EXISTS (SELECT FROM policy.policy p WHERE p.id = ref AND p.kind = 'rule')
    OR NOT EXISTS (SELECT FROM policy.value v WHERE v.policy = ref AND v.name LIKE 'disclosure\_%') THEN
    RETURN NULL;
  END IF;
  wrong := coalesce(
    circle_policy.disclosure_flaw(circle_policy.marks_of(ref), (SELECT p.circle FROM policy.policy p WHERE p.id = ref)),
    (SELECT circle.overlap_flaw('disclosure', p.applies, p.ends, p.replaces, p.id) FROM policy.policy p WHERE p.id = ref));
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT circle.disclose(ref, d.contributors, d.largest, d.two, d.views, d."from", d.until) INTO made
  FROM circle_policy.disclosure_of(ref) d;
  RETURN made;
END
$$;

-- The publication's parts as its rule names them, and its days; no row
-- for a policy that marks no `publish`.
CREATE FUNCTION circle_policy.publication_of(ref text) RETURNS TABLE (parts text[], "from" date, until date)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT circle.parts(v.literal), p.applies, p.ends
  FROM policy.policy p
  JOIN policy.value v ON v.policy = p.id AND v.name = 'publish'
  WHERE p.id = publication_of.ref AND p.kind = 'rule';
END;

-- Copies the publication into `circle.publication` in the write that
-- adopts it (`circle.publish`). Returns the row it made, or null for a
-- policy that marks no `publish`; a publication that is unsound, or
-- whose days meet another's it does not replace (`circle.overlap_flaw`),
-- is refused (SQLSTATE 09000).
CREATE FUNCTION circle_policy.publication_from(ref text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  wrong text;
  made bigint;
BEGIN
  IF NOT EXISTS (SELECT FROM circle_policy.publication_of(ref)) THEN
    RETURN NULL;
  END IF;
  wrong := coalesce(
    circle.publication_flaw(circle_policy.marks_of(ref), (SELECT p.circle FROM policy.policy p WHERE p.id = ref)),
    (SELECT circle.overlap_flaw('publication', p.applies, p.ends, p.replaces, p.id) FROM policy.policy p WHERE p.id = ref));
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT circle.publish(ref, o.parts, o."from", o.until) INTO made
  FROM circle_policy.publication_of(ref) o;
  RETURN made;
END
$$;

-- The particulars as their rule marks them, each as written, and its
-- days; no row for a policy that marks none of them.
CREATE FUNCTION circle_policy.particulars_of(ref text) RETURNS TABLE (name text, legal_name text, form text, capital text, siren text,
                                                                     rcs text, vat text, qst text, seat text, logo text, "from" date,
                                                                     until date)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT max(v.literal) FILTER (WHERE v.name = 'particulars_name'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_legal_name'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_form'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_capital'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_siren'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_rcs'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_vat'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_qst'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_seat'),
         max(v.literal) FILTER (WHERE v.name = 'particulars_logo'),
         p.applies, p.ends
  FROM policy.policy p
  JOIN policy.value v ON v.policy = p.id
  WHERE p.id = particulars_of.ref AND p.kind = 'rule'
  GROUP BY p.id, p.applies, p.ends
  HAVING bool_or(v.name = ANY (circle.particular_names()));
END;

-- Copies the coop's particulars into `circle.particulars` in the write
-- that adopts their rule (`circle.particularise`). Returns the row it
-- made, or null for a policy that marks none of them; particulars that
-- are unsound, or whose days meet another's they do not replace
-- (`circle.overlap_flaw`), are refused (SQLSTATE 09000).
CREATE FUNCTION circle_policy.particulars_from(ref text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  wrong text;
  made bigint;
BEGIN
  IF NOT EXISTS (SELECT FROM circle_policy.particulars_of(ref)) THEN
    RETURN NULL;
  END IF;
  wrong := coalesce(
    circle.particulars_flaw(circle_policy.marks_of(ref), (SELECT p.circle FROM policy.policy p WHERE p.id = ref)),
    (SELECT circle.overlap_flaw('particulars', p.applies, p.ends, p.replaces, p.id) FROM policy.policy p WHERE p.id = ref));
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT circle.particularise(ref, o.name, o.legal_name, o.form, o.capital, o.siren, o.rcs, o.vat, o.qst, o.seat, o.logo, o."from", o.until)
  INTO made
  FROM circle_policy.particulars_of(ref) o;
  RETURN made;
END
$$;

-- What is wrong with a setting rule, by its values as written
-- (`{"setting": "reactions", "value": "off"}`), adopted by `issuer`
-- from `day`, perhaps until `until`, replacing `replaces`, or null:
-- null too for a rule marking no `setting`. It marks a setting a slice
-- registered, its value, `on` or `off`, perhaps the circle it is for,
-- which only the assembly names other than itself, and nothing else; and
-- one rule sets a setting for a circle at a time
-- (`circle.setting_overlap`). `made` is the rule itself, once adopted.
CREATE FUNCTION circle_policy.setting_flaw(marked jsonb, issuer text, day date, until date, replaces text, made text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT coalesce(marked, '{}') ? 'setting' THEN NULL
    WHEN x.other IS NOT NULL THEN 'a setting rule marks its setting, its value and perhaps its circle, not ' || x.other
    WHEN NOT EXISTS (SELECT FROM circle.setting s WHERE s.name = v.setting)
      THEN 'no setting ' || v.setting || ': a rule sets one a slice offers, as {setting: reactions}'
    WHEN v.value IS NULL OR v.value NOT IN ('on', 'off')
      THEN 'a setting is on or off, as {value: off}, not ' || coalesce(marked ->> 'value', 'unmarked')
    WHEN NOT EXISTS (SELECT FROM circle.circle c WHERE c.id = v.circle) THEN 'no circle ' || v.circle
    WHEN v.circle <> setting_flaw.issuer AND setting_flaw.issuer IS DISTINCT FROM circle.assembly()
      THEN setting_flaw.issuer || ' sets its own settings, not ' || v.circle || '''s: only the assembly sets another circle''s'
    ELSE circle.setting_overlap(v.circle, v.setting, setting_flaw.day, setting_flaw.until, setting_flaw.replaces, setting_flaw.made)
  END
  FROM (
    SELECT btrim(marked ->> 'setting') AS setting, lower(btrim(marked ->> 'value')) AS value,
           coalesce(btrim(marked ->> 'circle'), setting_flaw.issuer) AS circle
  ) v,
  LATERAL (
    SELECT (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k NOT IN ('setting', 'value', 'circle') ORDER BY k LIMIT 1) AS other
  ) x;
END;

-- A setting rule's values as it marks them, the circle it is for, the
-- one adopting it where it names none, and its days; no row for a policy
-- that marks no `setting`.
CREATE FUNCTION circle_policy.setting_marked(ref text) RETURNS TABLE (setting text, value text, circle text, "from" date, until date)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT max(btrim(v.literal)) FILTER (WHERE v.name = 'setting'),
         max(lower(btrim(v.literal))) FILTER (WHERE v.name = 'value'),
         coalesce(max(btrim(v.literal)) FILTER (WHERE v.name = 'circle'), p.circle),
         p.applies, p.ends
  FROM policy.policy p
  JOIN policy.value v ON v.policy = p.id
  WHERE p.id = setting_marked.ref AND p.kind = 'rule'
  GROUP BY p.id, p.circle, p.applies, p.ends
  HAVING bool_or(v.name = 'setting');
END;

-- Copies a setting rule into `circle.setting_value` in the write that
-- adopts it (`circle.set_setting`). Returns the row it made, or null for
-- a policy that marks no `setting`; a rule whose values are unsound, or
-- whose days meet another's for the same setting and circle it does not
-- replace, is refused (SQLSTATE 09000).
CREATE FUNCTION circle_policy.setting_from(ref text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  wrong text;
  made bigint;
BEGIN
  IF NOT EXISTS (SELECT FROM circle_policy.setting_marked(ref)) THEN
    RETURN NULL;
  END IF;
  SELECT circle_policy.setting_flaw((SELECT jsonb_object_agg(v.name, v.literal) FROM policy.value v WHERE v.policy = ref),
                                    p.circle, p.applies, p.ends, p.replaces, p.id) INTO wrong
  FROM policy.policy p WHERE p.id = ref;
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT circle.set_setting(ref, o.circle, o.setting, o.value, o."from", o.until) INTO made
  FROM circle_policy.setting_marked(ref) o;
  RETURN made;
END
$$;

-- The commands a human-only rule marks, `{human_only: motion:motion:vote,
-- bill:bill:approve}`, each an op by its id, apart by commas, in the
-- order of their ids, once each; none for a value that marks none.
CREATE FUNCTION circle_policy.commands(literal text) RETURNS text[]
LANGUAGE sql IMMUTABLE
RETURN ARRAY(SELECT DISTINCT btrim(c) FROM regexp_split_to_table(coalesce(literal, ''), ',') c WHERE btrim(c) <> '' ORDER BY 1);

-- What is wrong with a human-only rule, by its values as written
-- (`{"human_only": "motion:motion:vote, bill:bill:approve"}`), adopted by
-- `issuer`, or null: null too for a rule marking no `human_only`. It is
-- the assembly's, the coop's own, and marks one or more commands, each
-- an op by its id, `<slice>:<entity>:<verb>`, and nothing else. A
-- command no slice installed yet is no flaw: the rule holds it once one
-- is.
CREATE FUNCTION circle_policy.human_only_flaw(marked jsonb, issuer text) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN NOT coalesce(marked, '{}') ? 'human_only' THEN NULL
    WHEN x.other IS NOT NULL THEN 'a human-only rule marks the commands only a person makes, not ' || x.other
    WHEN human_only_flaw.issuer IS DISTINCT FROM circle.assembly()
      THEN 'which commands only a person makes is the coop''s, and ' || coalesce(human_only_flaw.issuer, 'a circle')
        || ' is not its assembly: the assembly adopts a human-only rule'
    WHEN cardinality(circle_policy.commands(marked ->> 'human_only')) = 0
      THEN 'a human-only rule names the commands only a person makes, as {human_only: motion:motion:vote}'
    ELSE (SELECT c || ' is no command: a human-only rule names each by its id, as motion:motion:vote, apart by commas'
          FROM unnest(circle_policy.commands(marked ->> 'human_only')) c
          WHERE c !~ '^[a-z][a-z-]*:[a-z][a-z-]*:[a-z][a-z-]*$'
          LIMIT 1)
  END
  FROM (
    SELECT (SELECT k FROM jsonb_object_keys(coalesce(marked, '{}')) k
            WHERE k <> 'human_only' ORDER BY k LIMIT 1) AS other
  ) x;
END;

-- Copies a human-only rule's commands into `circle.human_only` in the
-- write that adopts it (`circle.reserve`). Returns how many it made, or
-- null for a policy that marks no `human_only`; a rule whose values are
-- unsound is refused (SQLSTATE 09000).
CREATE FUNCTION circle_policy.human_only_from(ref text) RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  marked jsonb;
  wrong text;
  made integer;
BEGIN
  SELECT jsonb_object_agg(v.name, v.literal) INTO marked
  FROM policy.policy p
  JOIN policy.value v ON v.policy = p.id
  WHERE p.id = ref AND p.kind = 'rule';
  IF NOT coalesce(marked, '{}') ? 'human_only' THEN
    RETURN NULL;
  END IF;
  SELECT circle_policy.human_only_flaw(marked, p.circle) INTO wrong FROM policy.policy p WHERE p.id = ref;
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  SELECT circle.reserve(ref, circle_policy.commands(marked ->> 'human_only'), p.applies, p.ends) INTO made
  FROM policy.policy p WHERE p.id = ref;
  RETURN made;
END
$$;

-- The commands a human-only rule marks, each on its policy's days, as
-- `circle.human_only` holds their copies once it is adopted; none for a
-- policy that marks none. The guards read it to judge those copies.
CREATE FUNCTION circle_policy.human_only_of(ref text) RETURNS TABLE (command text, "from" date, until date)
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT c, p.applies, p.ends
  FROM policy.policy p
  JOIN policy.value v ON v.policy = p.id AND v.name = 'human_only'
  CROSS JOIN LATERAL unnest(circle_policy.commands(v.literal)) c
  WHERE p.id = human_only_of.ref AND p.kind = 'rule';
END;

-- Copies a mandate policy's values into the mandate they grant, with its
-- issuer and the mandate it is issued under (`circle.issue`), or a right
-- policy's into the right (`circle.give`), in the write that adopts it.
-- Returns the mandate, or null for a right or a policy of another kind;
-- values that grant nothing are refused (SQLSTATE 09000).
CREATE FUNCTION circle_policy.grant_from(ref text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  k text;
  marked jsonb;
  wrong text;
  made bigint;
BEGIN
  SELECT p.kind INTO k FROM policy.policy p WHERE p.id = ref AND p.kind IN ('mandate', 'right');
  IF k IS NULL THEN
    RETURN NULL;
  END IF;
  marked := (SELECT jsonb_object_agg(v.name, v.literal) FROM policy.value v WHERE v.policy = ref);
  wrong := CASE k WHEN 'mandate' THEN circle_policy.mandate_flaw(marked) ELSE circle_policy.right_flaw(marked) END;
  IF wrong IS NOT NULL THEN
    RAISE EXCEPTION '%', wrong USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF k = 'mandate' THEN
    SELECT circle.issue(ref, m.grantee, p.circle, circle_policy.parent_of(ref), m.power, cella.amount(m."limit"), cella.amount(m.budget),
                        m.per, m.procedure, m.scope, m."from", m.until, m.currency) INTO made
    FROM circle_policy.mandated(ref) m
    JOIN policy.policy p ON p.id = ref;
    PERFORM circle.batch_terms(made, b.key, b.source, b.slices) FROM circle_policy.batch_of(ref) b;
  ELSE
    PERFORM circle.give(ref, m."right", m.power, cella.amount(m."limit"), m."from", m.until, m.currency)
    FROM circle_policy.mandated(ref) m;
  END IF;
  RETURN made;
END
$$;

-- Revokes what the policy it replaces granted, the day it applies,
-- whatever it is (`circle.withdraw`), with every mandate issued under
-- that one's mandate; then copies a disclosure rule's values into open
-- books (`circle_policy.disclosure_from`), a publication's into its
-- parts (`circle_policy.publication_from`), the particulars' into theirs
-- (`circle_policy.particulars_from`), a setting rule's into the
-- circle's value (`circle_policy.setting_from`) and a human-only rule's
-- into its commands (`circle_policy.human_only_from`), and a mandate or right
-- policy's into what it grants (`circle_policy.grant_from`), in the
-- write that adopts it, the order the graft's handler appends in.
-- Returns the mandate, or null for a right or a policy of another kind,
-- and the mandates it revoked; values that grant nothing are refused
-- (SQLSTATE 09000).
CREATE FUNCTION circle_policy.mandate_from(ref text) RETURNS TABLE (mandate bigint, revoked bigint[])
LANGUAGE plpgsql AS $$
DECLARE
  gone bigint[] := '{}';
BEGIN
  SELECT w.revoked INTO gone
  FROM policy.policy p
  CROSS JOIN LATERAL circle.withdraw(p.replaces, p.applies) w
  WHERE p.id = ref AND p.replaces IS NOT NULL;
  gone := coalesce(gone, '{}');
  PERFORM circle_policy.disclosure_from(ref);
  PERFORM circle_policy.publication_from(ref);
  PERFORM circle_policy.particulars_from(ref);
  PERFORM circle_policy.setting_from(ref);
  PERFORM circle_policy.human_only_from(ref);
  RETURN QUERY SELECT circle_policy.grant_from(ref), gone;
END
$$;

-- Revokes the mandate, the right, the disclosure values, the
-- publication or the particulars of a policy that ended, on the day it ended, in the write
-- that ends it, and with the mandate every mandate issued under it
-- (`circle.withdraw`). Returns the mandate, or null, and the mandates it
-- revoked, the policy's first.
CREATE FUNCTION circle_policy.mandate_ended(ref text) RETURNS TABLE (mandate bigint, revoked bigint[])
LANGUAGE plpgsql AS $$
DECLARE
  made bigint;
  gone bigint[];
BEGIN
  SELECT w.mandate, w.revoked INTO made, gone
  FROM policy.policy p
  CROSS JOIN LATERAL circle.withdraw(p.id, p.ends) w
  WHERE p.id = ref AND p.ends IS NOT NULL;
  RETURN QUERY SELECT made, coalesce(gone, '{}');
END
$$;

-- motion:policy:adopt, which the motion feat attaches it to — a mandate
-- policy the write adopted has its mandate, to the grantee, issued by
-- the circle that adopted it under the parent it holds, for the
-- power, capped and on the days its values and its policy say, and a
-- right policy its right; the mandate or the right of the policy it
-- replaces is revoked by the day it applies, and with that mandate every
-- mandate issued under it; a policy of another kind has neither; and a
-- rule's copies, its human-only commands among them, are exactly what
-- it marks, on its days, and the replaced one's revoked with it.
CREATE FUNCTION circle_policy.grants(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN r.kind NOT IN ('mandate', 'right') AND (m.id IS NOT NULL OR g.id IS NOT NULL)
      THEN r.id || ', a ' || r.kind || ', grants no mandate and gives no right'
    WHEN r.kind = 'mandate' AND (m.id IS NULL OR g.id IS NOT NULL)
      THEN r.id || ' grants no mandate: its values are copied as it is adopted'
    WHEN r.kind = 'right' AND (g.id IS NULL OR m.id IS NOT NULL)
      THEN r.id || ' gives no right: its values are copied as it is adopted'
    WHEN r.kind = 'mandate' AND NOT EXISTS (
      SELECT FROM circle_policy.mandated(r.id) v
      WHERE (m.grantee, m.power, cella.minor(m."limit"), cella.minor(m.budget), m.per, m.scope, m."from", m.until)
        IS NOT DISTINCT FROM (v.grantee, v.power, v."limit", v.budget, v.per, v.scope, v."from", v.until)
    ) THEN 'mandate ' || m.id || ' is not what ' || r.id || ' marks'
    WHEN r.kind = 'mandate' AND (m.issuer <> r.circle OR m.parent IS DISTINCT FROM circle_policy.parent_of(r.id))
      THEN 'mandate ' || m.id || ' is not issued by ' || r.circle || ', which adopted ' || r.id || ', under the mandate it holds for ' || m.power
    WHEN r.kind = 'mandate' AND (SELECT ROW(b.key, b.source, b.slices) FROM circle.batch b WHERE b.mandate = m.id)
      IS DISTINCT FROM (SELECT ROW(v.key, v.source, v.slices) FROM circle_policy.batch_of(r.id) v)
      THEN 'mandate ' || m.id || ' is not scoped to the batch ' || r.id || ' marks: its key, source and slices are copied as it is adopted'
    WHEN r.kind = 'right' AND NOT EXISTS (
      SELECT FROM circle_policy.mandated(r.id) v
      WHERE (g."right", g.power, cella.minor(g."limit"), g."from", g.until)
        IS NOT DISTINCT FROM (v."right", v.power, v."limit", v."from", v.until)
    ) THEN 'right ' || g.id || ' is not what ' || r.id || ' marks'
    WHEN r.kind = 'rule' AND EXISTS (SELECT FROM circle_policy.disclosure_of(r.id)) AND NOT EXISTS (
      SELECT FROM circle_policy.disclosure_of(r.id) v
      JOIN circle.disclosure s ON s.policy = r.id
      WHERE (s.contributors, s.largest, s.two, s."from", s.until) IS NOT DISTINCT FROM (v.contributors, v.largest, v.two, v."from", v.until)
        AND (SELECT coalesce(jsonb_object_agg(x.view, jsonb_build_object('contributors', x.contributors, 'largest', x.largest, 'two', x.two)), '{}')
             FROM circle.disclosure_view x WHERE x.disclosure = s.id) = v.views
    ) THEN r.id || ' sets no disclosure values open books reads: its values are copied as it is adopted'
    WHEN EXISTS (SELECT FROM circle.disclosure s WHERE s.policy = r.id) AND NOT EXISTS (SELECT FROM circle_policy.disclosure_of(r.id))
      THEN r.id || ' marks no disclosure value, and sets some'
    WHEN r.kind = 'rule' AND EXISTS (SELECT FROM circle_policy.publication_of(r.id)) AND NOT EXISTS (
      SELECT FROM circle_policy.publication_of(r.id) v
      JOIN circle.publication s ON s.policy = r.id
      WHERE (s.parts, s."from", s.until) IS NOT DISTINCT FROM (v.parts, v."from", v.until)
    ) THEN r.id || ' publishes nothing the structure''s policies read: its parts are copied as it is adopted'
    WHEN EXISTS (SELECT FROM circle.publication s WHERE s.policy = r.id) AND NOT EXISTS (SELECT FROM circle_policy.publication_of(r.id))
      THEN r.id || ' marks no publish, and publishes some'
    WHEN r.kind = 'rule' AND EXISTS (SELECT FROM circle_policy.particulars_of(r.id)) AND NOT EXISTS (
      SELECT FROM circle_policy.particulars_of(r.id) v
      JOIN circle.particulars s ON s.policy = r.id
      WHERE (s.name, s.legal_name, s.form, s.capital, s.siren, s.rcs, s.vat, s.qst, s.seat, s.logo, s."from", s.until)
        IS NOT DISTINCT FROM (v.name, v.legal_name, v.form, v.capital, v.siren, v.rcs, v.vat, v.qst, v.seat, v.logo, v."from", v.until)
    ) THEN r.id || ' sets no particulars the coop''s papers read: its values are copied as it is adopted'
    WHEN EXISTS (SELECT FROM circle.particulars s WHERE s.policy = r.id) AND NOT EXISTS (SELECT FROM circle_policy.particulars_of(r.id))
      THEN r.id || ' marks no particulars, and sets some'
    WHEN r.kind = 'rule' AND EXISTS (SELECT FROM circle_policy.setting_marked(r.id)) AND NOT EXISTS (
      SELECT FROM circle_policy.setting_marked(r.id) v
      JOIN circle.setting_value s ON s.policy = r.id
      WHERE (s.circle, s.setting, s.value, s."from", s.until) IS NOT DISTINCT FROM (v.circle, v.setting, v.value, v."from", v.until)
    ) THEN r.id || ' sets no setting a circle reads: its value is copied as it is adopted'
    WHEN EXISTS (SELECT FROM circle.setting_value s WHERE s.policy = r.id) AND NOT EXISTS (SELECT FROM circle_policy.setting_marked(r.id))
      THEN r.id || ' marks no setting, and sets one'
    WHEN r.kind = 'rule' AND EXISTS (SELECT FROM circle_policy.human_only_of(r.id)) AND (
      EXISTS (SELECT v.command, v."from", v.until FROM circle_policy.human_only_of(r.id) v
              EXCEPT SELECT s.command, s."from", s.until FROM circle.human_only s WHERE s.policy = r.id)
      OR EXISTS (SELECT s.command, s."from", s.until FROM circle.human_only s WHERE s.policy = r.id
              EXCEPT SELECT v.command, v."from", v.until FROM circle_policy.human_only_of(r.id) v)
    ) THEN r.id || ' does not make human-only the commands it marks: its commands are copied as it is adopted'
    WHEN EXISTS (SELECT FROM circle.human_only s WHERE s.policy = r.id) AND NOT EXISTS (SELECT FROM circle_policy.human_only_of(r.id))
      THEN r.id || ' marks no human-only command, and makes some'
    WHEN EXISTS (SELECT FROM circle.mandate o WHERE o.policy = r.replaces AND (o.revoked IS NULL OR o.revoked > r.applies))
      OR EXISTS (SELECT FROM circle.right o WHERE o.policy = r.replaces AND o.revoked IS DISTINCT FROM r.applies)
      OR EXISTS (SELECT FROM circle.disclosure o WHERE o.policy = r.replaces AND o.revoked IS DISTINCT FROM r.applies)
      OR EXISTS (SELECT FROM circle.publication o WHERE o.policy = r.replaces AND o.revoked IS DISTINCT FROM r.applies)
      OR EXISTS (SELECT FROM circle.particulars o WHERE o.policy = r.replaces AND o.revoked IS DISTINCT FROM r.applies)
      OR EXISTS (SELECT FROM circle.setting_value o WHERE o.policy = r.replaces AND o.revoked IS DISTINCT FROM r.applies)
      OR EXISTS (SELECT FROM circle.human_only o WHERE o.policy = r.replaces AND o.revoked IS DISTINCT FROM r.applies)
      THEN 'what ' || r.replaces || ' granted is not revoked the day ' || r.id || ' applies'
    ELSE (SELECT circle.outlives(o.id, r.applies) FROM circle.mandate o WHERE o.policy = r.replaces)
  END
  FROM policy.policy r
  LEFT JOIN circle.mandate m ON m.policy = r.id
  LEFT JOIN circle.right g ON g.policy = r.id
  WHERE r.id = payload ->> 'policy';
END;

-- motion:policy:end, which the motion feat attaches it to — the mandate or
-- the right of a policy the write ended is revoked by the day it ends,
-- and with the mandate every mandate issued under it, as are its copies,
-- its human-only commands among them.
CREATE FUNCTION circle_policy.revokes(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(
    (SELECT 'mandate ' || m.id || ' of ' || r.id || ' is not revoked the day it ends'
     FROM circle.mandate m WHERE m.policy = r.id AND r.kind = 'mandate' AND (m.revoked IS NULL OR m.revoked > r.ends)),
    (SELECT circle.outlives(m.id, r.ends) FROM circle.mandate m WHERE m.policy = r.id AND r.kind = 'mandate'),
    (SELECT 'right ' || g.id || ' of ' || r.id || ' is not revoked the day it ends'
     FROM circle.right g WHERE g.policy = r.id AND r.kind = 'right' AND g.revoked IS DISTINCT FROM r.ends),
    (SELECT 'the disclosure values of ' || r.id || ' are not revoked the day it ends'
     FROM circle.disclosure s WHERE s.policy = r.id AND s.revoked IS DISTINCT FROM r.ends),
    (SELECT 'the publication of ' || r.id || ' is not revoked the day it ends'
     FROM circle.publication s WHERE s.policy = r.id AND s.revoked IS DISTINCT FROM r.ends),
    (SELECT 'the particulars of ' || r.id || ' are not revoked the day it ends'
     FROM circle.particulars s WHERE s.policy = r.id AND s.revoked IS DISTINCT FROM r.ends),
    (SELECT 'the setting value of ' || r.id || ' is not revoked the day it ends'
     FROM circle.setting_value s WHERE s.policy = r.id AND s.revoked IS DISTINCT FROM r.ends),
    (SELECT 'the human-only commands of ' || r.id || ' are not revoked the day it ends'
     FROM circle.human_only s WHERE s.policy = r.id AND s.revoked IS DISTINCT FROM r.ends LIMIT 1)
  )
  FROM policy.policy r
  WHERE r.id = payload ->> 'policy';
END;

-- motion:policy:adopt and motion:policy:end, which the motion feat
-- attaches it to — a write that ends, or adopts a policy replacing, one
-- that grants the assembly a collective `adopt-policy` mandate with no
-- `until` (`circle.sovereign_by`) leaves it still keeping one
-- (`circle.sovereignty`).
CREATE FUNCTION circle_policy.sovereign(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT circle.sovereignty('{}', '[]')
  FROM policy.policy p
  WHERE p.id = payload ->> 'policy'
    AND (circle.sovereign_by(p.id) OR circle.sovereign_by(p.replaces));
END;
GRANT USAGE ON SCHEMA circle_policy TO cella_app, cella_guards;
