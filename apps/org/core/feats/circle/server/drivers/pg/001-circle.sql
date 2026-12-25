CREATE SCHEMA circle;

-- What a mandate is granted to: a circle or a role, one row for each, by
-- its id; a circle's role, a role every circle has (`*`) as it is held
-- in one circle, one row for each pair, its `circle` and `role` beside
-- its id; or the members of a circle, one row for each circle, its
-- `circle` beside its id (`circle.members_of`), and one for the members
-- of every circle, with no `circle`; or `person`, one row, the one
-- grantee no circle holds, held by every person core's person knows and
-- never an agent, for what the law gives a person over their own. So
-- circles, roles, circles' roles, members and `person` share one key and
-- a mandate's recipient is one foreign key. Never a person by name: a
-- person holds a role by a tenure, and what is granted to a circle's
-- members by being one. Its rows are made by the triggers below as each
-- circle and role is, and the members of every circle's and `person`'s at
-- the end of this file, so no circle or role may take the id `person`.
CREATE TABLE circle.grantee (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('circle', 'role', 'circle_role', 'members', 'person')),
  circle text,
  role text,
  CHECK (CASE kind WHEN 'circle_role' THEN circle IS NOT NULL AND role IS NOT NULL
                   WHEN 'members' THEN role IS NULL
                   ELSE circle IS NULL AND role IS NULL END),
  UNIQUE (circle, role)
);

-- A circle of the coop: its members, the membership feat's, and
-- its decision rule, the procedure its motions are decided by where
-- nothing they act under asks another. Circles never nest: no circle has
-- a parent, and `assembly` marks the general assembly, one circle only,
-- which holds every power inherently.
CREATE TABLE circle.circle (
  id text PRIMARY KEY,
  name text NOT NULL,
  assembly boolean NOT NULL DEFAULT false,
  purpose text NOT NULL DEFAULT '',
  procedure text NOT NULL DEFAULT 'consent' CHECK (procedure IN ('consent', 'majority'))
);

CREATE UNIQUE INDEX one_assembly ON circle.circle ((true)) WHERE assembly;

-- A named duty that mandates attach to: in one circle, or in every working
-- circle (`*`). `holders` caps how many hold it at once in a circle, by
-- their tenures; none, uncapped. `owner`, the slice that registered it
-- from its migration (`circle.register_role`), as membership-project
-- registers `project-member`; none for a role a motion made, the coop's.
CREATE TABLE circle.role (
  id text PRIMARY KEY,
  circle text NOT NULL,
  name text NOT NULL,
  duty text NOT NULL DEFAULT '',
  holders int CHECK (holders > 0),
  owner text CHECK (owner ~ '^[a-z][a-z-]*$')
);

-- Each circle and each role is a grantee, made with it: an id the other
-- kind holds already is refused.
CREATE FUNCTION circle.granted_to() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM circle.grantee g WHERE g.id = NEW.id AND g.kind <> TG_ARGV[0]) THEN
    RAISE EXCEPTION '% is a % already: a circle and a role never share an id', NEW.id, (SELECT g.kind FROM circle.grantee g WHERE g.id = NEW.id)
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  INSERT INTO circle.grantee (id, kind) VALUES (NEW.id, TG_ARGV[0]) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END
$$;

CREATE TRIGGER granted_to BEFORE INSERT ON circle.circle
  FOR EACH ROW EXECUTE FUNCTION circle.granted_to('circle');
CREATE TRIGGER granted_to BEFORE INSERT ON circle.role
  FOR EACH ROW EXECUTE FUNCTION circle.granted_to('role');

ALTER TABLE circle.circle ADD FOREIGN KEY (id) REFERENCES circle.grantee;
ALTER TABLE circle.role ADD FOREIGN KEY (id) REFERENCES circle.grantee;
ALTER TABLE circle.grantee ADD FOREIGN KEY (circle) REFERENCES circle.circle ON DELETE CASCADE;
ALTER TABLE circle.grantee ADD FOREIGN KEY (role) REFERENCES circle.role ON DELETE CASCADE;

-- The id of a circle's members as a grantee: `members:`, then the
-- circle's id, or `*` for the members of every circle, which no circle's,
-- role's or circle's role's id holds, since none holds a colon.
CREATE FUNCTION circle.members_of(circle text) RETURNS text
LANGUAGE sql IMMUTABLE
RETURN 'members:' || members_of.circle;

-- The id of a circle's role: the circle's, a dot, the role's, as
-- `web.lead`, which no role's id holds, since a role's is a key of
-- letters, digits and hyphens (`circle.keyed`), and which holds no `@`,
-- as a person's address does.
CREATE FUNCTION circle.circle_role(circle text, role text) RETURNS text
LANGUAGE sql IMMUTABLE
RETURN circle_role.circle || '.' || circle_role.role;

-- Each circle holds every `*` role as a grantee of its own, made as the
-- circle is for every `*` role there is, and as a `*` role is for every
-- circle there is, so a mandate on one circle's role has its grantee from
-- the day both are made; and its members, made with it.
CREATE FUNCTION circle.held_in() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_ARGV[0] = 'circle' THEN
    INSERT INTO circle.grantee (id, kind, circle, role)
    SELECT circle.circle_role(NEW.id, r.id), 'circle_role', NEW.id, r.id FROM circle.role r WHERE r.circle = '*'
    ON CONFLICT DO NOTHING;
    INSERT INTO circle.grantee (id, kind, circle) VALUES (circle.members_of(NEW.id), 'members', NEW.id)
    ON CONFLICT DO NOTHING;
  ELSIF NEW.circle = '*' THEN
    INSERT INTO circle.grantee (id, kind, circle, role)
    SELECT circle.circle_role(c.id, NEW.id), 'circle_role', c.id, NEW.id FROM circle.circle c
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER held_in AFTER INSERT ON circle.circle
  FOR EACH ROW EXECUTE FUNCTION circle.held_in('circle');
CREATE TRIGGER held_in AFTER INSERT ON circle.role
  FOR EACH ROW EXECUTE FUNCTION circle.held_in('role');

-- A grant of one power to one grantee, a role, an individual mandate, a
-- circle's members, each of whom holds it alone, or a circle as a whole,
-- a collective mandate its motions use, for a term:
-- the values of the mandate policy that grants it, copied as it is
-- adopted (`circle.issue`). `limit` caps a single write, `budget`
-- a total over `per`; never both. `from` and `until` are the days its
-- policy applies; `revoked`, the day its policy ended, from which it
-- grants nothing. `issuer` is the circle whose motion adopted it, and
-- `parent` the mandate it is issued under, one its issuer holds; none for
-- a mandate the assembly issues, a root of the provenance tree.
-- `procedure` names the procedure the motions acting under it are
-- decided by, which passes down its chain; the motion feat holds
-- procedures, so this feat keeps its name alone. `scope` is the
-- condition on what it covers: a circle's id; `own`, the circle its
-- holder is a member of or holds the role in; `held`, the record their
-- tenure is held for; `holder`, a record whose person is its holder;
-- none, the whole coop. A circle's own copy of
-- the default bundle has no policy: `template` is the mandate of the
-- bundle it was copied from as the circle was created (`circle.copy`),
-- whose policy says it, and every other mandate is its policy's alone.
CREATE TABLE circle.mandate (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  grantee text NOT NULL REFERENCES circle.grantee,
  issuer text NOT NULL REFERENCES circle.grantee,
  parent bigint REFERENCES circle.mandate,
  power text NOT NULL CHECK (power ~ '^[a-z][a-z-]*$'),
  policy text UNIQUE,
  template bigint REFERENCES circle.mandate,
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  "limit" cella.amount,
  budget cella.amount,
  per text CHECK (per IN ('month', 'year')),
  procedure text CHECK (procedure ~ '^[a-z][a-z-]*$'),
  scope text,
  "from" date NOT NULL,
  until date,
  revoked date,
  CHECK ("limit" IS NULL OR budget IS NULL),
  CHECK ((budget IS NULL) = (per IS NULL)),
  CHECK (until IS NULL OR "from" < until),
  CHECK ((policy IS NULL) = (template IS NOT NULL))
);

CREATE INDEX ON circle.mandate (grantee);
CREATE INDEX ON circle.mandate (template);
CREATE INDEX ON circle.mandate (power);
CREATE INDEX ON circle.mandate (parent);

-- A batch mandate's terms, a mandate for `import` scoped to one batch:
-- the import key it names, the public half of an Ed25519 key in its 32
-- bytes, the source the batch comes from and the slices it writes, by
-- their schemas, copied from its policy's values as it is adopted
-- (`circle.batch_terms`). A key names one mandate. Whether its batch has
-- opened is the notary's, which retires the key (`cella.import`).
CREATE TABLE circle.batch (
  mandate bigint PRIMARY KEY REFERENCES circle.mandate,
  key bytea NOT NULL UNIQUE CHECK (length(key) = 32),
  source text NOT NULL CHECK (btrim(source) <> ''),
  slices text[] NOT NULL CHECK (cardinality(slices) > 0)
);

-- A power the legal form gives every person, member or employee as such,
-- no mandate: it has no grantee, no issuer and no chain. The values of
-- the right policy that gives it, copied as it is adopted, on its
-- policy's days; `limit` caps a single write.
CREATE TABLE circle.right (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "right" text NOT NULL CHECK ("right" IN ('person', 'member', 'employee')),
  power text NOT NULL CHECK (power ~ '^[a-z][a-z-]*$'),
  policy text NOT NULL UNIQUE,
  currency char(3) NOT NULL DEFAULT cella.base() CHECK (currency ~ '^[A-Z]{3}$'),
  "limit" cella.amount,
  "from" date NOT NULL,
  until date,
  revoked date,
  CHECK (until IS NULL OR "from" < until)
);

CREATE INDEX ON circle.right (power);

-- Open books' disclosure values: what of a shared total of members' own
-- figures every member reads, copied from the assembly's rule that marks
-- them as it is adopted (`circle.disclose`), on its policy's days.
-- `contributors` is the fewest people a cell may count, `largest` the
-- most of it one may put in and `two` the most two may, in percent, for
-- every counted view the rule names no values of its own for, all three
-- null where it marks none; `revoked`, the day its rule ended or was
-- replaced.
CREATE TABLE circle.disclosure (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  policy text NOT NULL UNIQUE,
  contributors integer CHECK (contributors BETWEEN 1 AND 200),
  largest numeric CHECK (largest BETWEEN 20 AND 100),
  two numeric CHECK (two BETWEEN 40 AND 100),
  "from" date NOT NULL,
  until date,
  revoked date,
  CHECK (largest <= two),
  CHECK ((contributors IS NULL) = (largest IS NULL) AND (largest IS NULL) = (two IS NULL)),
  CHECK (until IS NULL OR "from" < until)
);

-- A disclosure rule's values for one counted view, `<schema>.<view>`,
-- which replace that view's floor and the rule's values for every view;
-- on its rule's days, ended with it.
CREATE TABLE circle.disclosure_view (
  disclosure bigint NOT NULL REFERENCES circle.disclosure (id),
  view text NOT NULL CHECK (view ~ '^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$'),
  contributors integer NOT NULL CHECK (contributors BETWEEN 1 AND 200),
  largest numeric NOT NULL CHECK (largest BETWEEN 20 AND 100),
  two numeric NOT NULL CHECK (two BETWEEN 40 AND 100),
  PRIMARY KEY (disclosure, view),
  CHECK (largest <= two)
);

-- Who counted on the motion that adopted a policy, its electorate, by
-- the policy's id and each person's address, kept as the motion feat
-- adopts it (`circle.elect`): open books' disclosure rule binds the
-- figures of these people alone, and the rest keep each feat's floor
-- until they opt in (`circle_person.floored`).
CREATE TABLE circle.electorate (
  policy text NOT NULL,
  person text NOT NULL,
  PRIMARY KEY (policy, person)
);

-- What of the structure the coop publishes to every person signed in,
-- member or not: the parts its assembly's publication rule names,
-- copied as it is adopted (`circle.publish`), on its policy's
-- days; `revoked`, the day its rule ended or was replaced.
CREATE TABLE circle.publication (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  policy text NOT NULL UNIQUE,
  parts text[] NOT NULL CHECK (cardinality(parts) > 0 AND parts <@ ARRAY['circles', 'roles', 'mandates', 'seats', 'register']),
  "from" date NOT NULL,
  until date,
  revoked date,
  CHECK (until IS NULL OR "from" < until)
);

-- The coop's particulars: what it is called and the mentions its papers
-- print, copied from the assembly's rule that marks them as it is
-- adopted (`circle.particularise`), on its policy's days, each a text as
-- written, a value it marks not being null; `logo`, its mark, an SVG
-- `circle.logo_flaw` passed; `revoked`, the day its rule ended or was
-- replaced.
CREATE TABLE circle.particulars (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  policy text NOT NULL UNIQUE,
  name text NOT NULL CHECK (name ~ '\S'),
  legal_name text,
  form text,
  capital text,
  siren text,
  rcs text,
  vat text,
  qst text,
  seat text,
  logo text CHECK (length(logo) <= 4096),
  "from" date NOT NULL,
  until date,
  revoked date,
  CHECK (until IS NULL OR "from" < until)
);

-- The settings slices offer: each a value a coop or a circle sets for
-- itself, never one person, a switch, `on` or `off`, with its default and
-- the slice that registered it (`circle.register_setting`), from its
-- migration alone.
CREATE TABLE circle.setting (
  name text PRIMARY KEY CHECK (name ~ '^[a-z][a-z0-9_]*$'),
  "default" text NOT NULL CHECK ("default" IN ('on', 'off')),
  owner text NOT NULL CHECK (owner ~ '^[a-z][a-z-]*$')
);

COMMENT ON TABLE circle.setting IS 'registry: the settings the slices register from their migrations, the same in every scope';

-- A circle's value of a setting, copied from the rule that marks it as
-- it is adopted (`circle.set_setting`), on its policy's days; `revoked`, the day
-- its rule ended or was replaced.
CREATE TABLE circle.setting_value (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  policy text NOT NULL UNIQUE,
  circle text NOT NULL REFERENCES circle.circle,
  setting text NOT NULL REFERENCES circle.setting,
  value text NOT NULL CHECK (value IN ('on', 'off')),
  "from" date NOT NULL,
  until date,
  revoked date,
  CHECK (until IS NULL OR "from" < until)
);

CREATE INDEX ON circle.setting_value (circle, setting);

-- The commands only a person makes, each by its op, as the assembly's
-- rule marks them, copied as it is adopted (`circle.reserve`), on its
-- policy's days; `revoked`, the day its rule ended or was replaced.
-- Cella lists none of its own: a coop that adopted no such rule has none.
CREATE TABLE circle.human_only (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  policy text NOT NULL,
  command text NOT NULL CHECK (command ~ '^[a-z][a-z-]*:[a-z][a-z-]*:[a-z][a-z-]*$'),
  "from" date NOT NULL,
  until date,
  revoked date,
  UNIQUE (policy, command),
  CHECK (until IS NULL OR "from" < until)
);

CREATE INDEX ON circle.human_only (command);

GRANT USAGE ON SCHEMA circle TO cella_app, cella_guards;
GRANT SELECT ON ALL TABLES IN SCHEMA circle TO cella_app, cella_guards;

-- The general assembly's id: the one circle marked so, or null before
-- the coop is founded. It runs as its owner, so whoever applies to it
-- learns its id, and nothing more of the structure.
CREATE FUNCTION circle.assembly() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT c.id FROM circle.circle c WHERE c.assembly;
END;

-- The members of every circle, built in: a mandate granted to them is
-- held by each person a circle counts as its member, in that circle, as
-- proposing and discussing its motions, `propose` and `discuss`, are
-- granted in Lanterne; a member of one circle holds it in no other.
INSERT INTO circle.grantee (id, kind) VALUES (circle.members_of('*'), 'members');

-- `person`, built in: the one grantee no circle holds. A mandate granted
-- to it is held by every person core's person knows on a day, never an
-- agent, with no seat and in no circle (`circle_person.holds`); no
-- mandate an org grants names it (`circle_policy.mandate_flaw`), its
-- mandates being the law's.
INSERT INTO circle.grantee (id, kind) VALUES ('person', 'person');
