CREATE SCHEMA proposal;

CREATE SEQUENCE proposal.number;

-- An idea put to the coop, authored and revised over time, apart from
-- any motion that decides it: drafted by its authors, opened for
-- discussion, and in the end adopted by a motion or withdrawn by its
-- authors. A proposal no motion adopted stays open, revisable, however
-- many motions weighed it; which did is motion-proposal's. Its body, once
-- core body's scaffold gives it one, is its working text, which its authors
-- edit live; each revision freezes it (`proposal.revision`). `joint` is
-- the circle that authors it jointly, every seat of which co-edits it
-- beside its authors, or none; its owning circle is the circle it
-- belongs to.
CREATE TABLE proposal.proposal (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id text PRIMARY KEY DEFAULT 'p-' || nextval('proposal.number'),
  title text NOT NULL CHECK (title <> ''),
  joint text REFERENCES circle.grantee,
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'open', 'adopted', 'withdrawn')),
  created date NOT NULL,
  opened date,
  ended date,
  -- The motion that adopted it, by its id, and the revision it adopted.
  motion text,
  adopted integer,
  CHECK (state <> 'draft' OR (opened IS NULL AND ended IS NULL)),
  CHECK (state NOT IN ('open', 'adopted') OR opened IS NOT NULL),
  CHECK ((state IN ('adopted', 'withdrawn')) = (ended IS NOT NULL)),
  CHECK ((state = 'adopted') = (motion IS NOT NULL AND adopted IS NOT NULL))
);

GRANT USAGE ON SCHEMA proposal TO cella_app, cella_guards;
GRANT SELECT, INSERT, UPDATE ON proposal.proposal TO cella_app;
GRANT USAGE ON SEQUENCE proposal.number TO cella_app;
GRANT SELECT ON proposal.proposal TO cella_guards;

-- A proposal moves only along its lifecycle, core/ts/shared/models/status.ts:
-- a draft published, a draft or an open one withdrawn, an open one
-- adopted, each once; anything else is refused whatever wrote it, but
-- the notary's redaction of its title (`cella.redacting()`). These are
-- the moves its writes make, each from the state its handler's update
-- names, so whatever they let stand stands. It fires by the columns an
-- update sets, every one but the body, which `005-body.sql` adds and
-- its authors save, not by the values it changes. A column
-- `proposal.proposal` gains is added to its list.
CREATE FUNCTION proposal.moves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF cella.redacting() THEN
    RETURN NEW;
  END IF;
  IF (OLD.state, NEW.state) NOT IN (('draft', 'open'), ('draft', 'withdrawn'), ('open', 'withdrawn'), ('open', 'adopted')) THEN
    RAISE EXCEPTION '% is %, and cannot become %', OLD.id, OLD.state, NEW.state
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER moves BEFORE UPDATE OF circle, id, title, joint, state, created, opened, ended, motion, adopted ON proposal.proposal
  FOR EACH ROW EXECUTE FUNCTION proposal.moves();

-- A proposal's authors, each a person the coop knows, in the order they
-- joined it: the one who drafted it first. Each edits its body, revises,
-- publishes and withdraws it, and adds another author.
CREATE TABLE proposal.author (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  proposal text NOT NULL REFERENCES proposal.proposal,
  person text NOT NULL REFERENCES person.person,
  joined date NOT NULL,
  PRIMARY KEY (proposal, person)
);

CREATE INDEX ON proposal.author (person);

-- A revision: the proposal's body frozen, numbered in its proposal,
-- `<proposal>@<n>`, with what changed in its authors' words. Its
-- canonical form and its BLAKE3 hash are the database's, computed from
-- the snapshot by the cella extension, as a document version's are; a
-- motion weighs a revision, never the working text. A revision never
-- changes.
CREATE TABLE proposal.revision (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  proposal text NOT NULL REFERENCES proposal.proposal,
  n integer NOT NULL CHECK (n > 0),
  id text NOT NULL GENERATED ALWAYS AS (proposal || '@' || n) STORED UNIQUE,
  revised date NOT NULL,
  note text NOT NULL DEFAULT '',
  snapshot bytea NOT NULL,
  canonical text NOT NULL GENERATED ALWAYS AS (cella.document_canonical(snapshot)) STORED,
  hash bytea NOT NULL GENERATED ALWAYS AS (cella.document_hash(snapshot)) STORED,
  PRIMARY KEY (proposal, n)
);

CREATE FUNCTION proposal.permanent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a proposal''s revision never changes'
    USING ERRCODE = 'triggered_action_exception';
END
$$;

CREATE TRIGGER permanent BEFORE UPDATE OR DELETE ON proposal.revision
  FOR EACH ROW EXECUTE FUNCTION proposal.permanent();

-- A proposal's authors and revisions are in its circle, copied as each is
-- made.
CREATE FUNCTION proposal.in_its_circle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.circle := coalesce((SELECT p.circle FROM proposal.proposal p WHERE p.id = NEW.proposal), NEW.circle);
  RETURN NEW;
END
$$;

CREATE TRIGGER in_its_circle BEFORE INSERT ON proposal.author
  FOR EACH ROW EXECUTE FUNCTION proposal.in_its_circle();

CREATE TRIGGER in_its_circle BEFORE INSERT ON proposal.revision
  FOR EACH ROW EXECUTE FUNCTION proposal.in_its_circle();

-- Each proposal's latest revision.
CREATE VIEW proposal.latest WITH (security_invoker = true) AS
SELECT DISTINCT ON (r.proposal) r.proposal, r.n, r.id, r.revised, r.hash
FROM proposal.revision r
ORDER BY r.proposal, r.n DESC;

GRANT SELECT, INSERT ON proposal.author, proposal.revision TO cella_app;
GRANT SELECT ON proposal.latest TO cella_app, cella_guards;
GRANT SELECT ON proposal.author, proposal.revision TO cella_guards;

COMMENT ON COLUMN proposal.revision.note IS 'not personal: what a revision changes, in its authors'' words about the coop''s text, as the revision is';
