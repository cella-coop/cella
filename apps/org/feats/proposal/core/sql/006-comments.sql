-- proposal's threads, written by `cella scaffold comments proposal`.
--
-- A comment on a proposal, under the receipt of the write that posted it: a
-- root, or a reply to a root of the same proposal, never to a reply, so
-- replies are flat, one level. Only a root is resolved, on its day, and a
-- new reply reopens it. Its text is its author's free text, a mention in
-- it `@[address]`; `proposal.mention` holds who each names. It is in its
-- proposal's circle, copied as it is made.
CREATE TABLE proposal.comment (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  id bigint PRIMARY KEY,
  proposal text NOT NULL REFERENCES proposal.proposal,
  author text NOT NULL REFERENCES person.person,
  parent bigint,
  text text NOT NULL CHECK (btrim(text) <> ''),
  posted date NOT NULL,
  resolved date,
  UNIQUE (proposal, id),
  FOREIGN KEY (proposal, parent) REFERENCES proposal.comment (proposal, id),
  CHECK (parent < id),
  CHECK (parent IS NULL OR resolved IS NULL)
);

CREATE INDEX ON proposal.comment (proposal);

-- Each person a comment's text mentions, `n` the place of the mention in
-- it, by their address, the pseudonym every entry names them by: the
-- thread draws them by their name as it stands.
CREATE TABLE proposal.mention (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  comment bigint NOT NULL REFERENCES proposal.comment,
  n integer NOT NULL CHECK (n > 0),
  person text NOT NULL REFERENCES person.person,
  PRIMARY KEY (comment, n),
  UNIQUE (comment, person)
);

CREATE INDEX ON proposal.mention (person);

-- A person's reaction to a comment, one of core body's fixed six: one row
-- per comment, person and emoji, there while it is on, the person by
-- their address. It is in its comment's circle, copied as it is made.
CREATE TABLE proposal.reaction (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  comment bigint NOT NULL REFERENCES proposal.comment,
  person text NOT NULL REFERENCES person.person,
  emoji text NOT NULL CHECK (emoji IN ('👍', '❤️', '😄', '🎉', '👀', '🙏')),
  PRIMARY KEY (comment, person, emoji)
);

CREATE FUNCTION proposal.in_its_thread() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'comment' THEN
    NEW.circle := coalesce((SELECT t.circle FROM proposal.proposal t WHERE t.id = NEW.proposal), NEW.circle);
  ELSE
    NEW.circle := coalesce((SELECT c.circle FROM proposal.comment c WHERE c.id = NEW.comment), NEW.circle);
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER in_its_thread BEFORE INSERT ON proposal.comment
  FOR EACH ROW EXECUTE FUNCTION proposal.in_its_thread();

CREATE TRIGGER in_its_thread BEFORE INSERT ON proposal.mention
  FOR EACH ROW EXECUTE FUNCTION proposal.in_its_thread();

CREATE TRIGGER in_its_thread BEFORE INSERT ON proposal.reaction
  FOR EACH ROW EXECUTE FUNCTION proposal.in_its_thread();

GRANT SELECT, INSERT ON proposal.comment, proposal.mention TO cella_app;
GRANT UPDATE (resolved) ON proposal.comment TO cella_app;
GRANT SELECT, INSERT, DELETE ON proposal.reaction TO cella_app;
GRANT SELECT ON proposal.comment, proposal.mention, proposal.reaction TO cella_guards;

-- Posting, resolving and reacting need `discuss` in the proposal's circle,
-- which every seat there holds.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('proposal:comment:post', 'discuss', NULL, 'proposal'),
  ('proposal:comment:resolve', 'discuss', NULL, 'proposal'),
  ('proposal:comment:react', 'discuss', NULL, 'proposal');

-- Each guard's WHENs are proposal's rules, core/ts/shared/models/rules.ts,
-- compiled by its driver, but the one it marks sqlOnly;
-- core/ts/_tests/conformance.test.ts holds them equal.

-- proposal:comment:post: the comment is the actor's own, and is what its
-- payload names: its proposal, its parent, its text and its mentions, each in
-- the order its text gives them. A reply answers a root: a reply to a
-- reply is refused, naming the root to reply to, as is a mention of no
-- one the coop knows. That the actor may discuss in the proposal's circle is
-- the power's guard's, over the proposal's own circle
-- (`proposal.owning_comment`).
CREATE FUNCTION proposal.posts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL THEN 'no comment ' || coalesce(p.comment, 'is named')
    WHEN r.parent IS NOT NULL THEN 'comment ' || r.id || ' is a reply: reply to its root, comment ' || r.parent
    WHEN u.person IS NOT NULL THEN 'a mention names no one the coop knows: mention someone the picker offers'
    WHEN c.author IS DISTINCT FROM cella.actor() THEN 'the actor may not post as another person: a comment is its author''s own'
    WHEN c.proposal IS DISTINCT FROM p.proposal OR c.parent IS DISTINCT FROM p.parent OR c.text IS DISTINCT FROM p.text
      THEN 'comment ' || c.id || ' was posted otherwise than its payload names'
    WHEN ARRAY(SELECT m.person FROM proposal.mention m WHERE m.comment = c.id ORDER BY m.n)
         IS DISTINCT FROM ARRAY(SELECT jsonb_array_elements_text(coalesce(p.mentions, '[]')))
      THEN 'comment ' || c.id || ' was posted otherwise than its payload names'
  END
  FROM (
    SELECT payload ->> 'comment' AS comment, payload ->> 'proposal' AS proposal, (payload ->> 'parent')::bigint AS parent,
           payload ->> 'text' AS text, payload -> 'mentions' AS mentions
  ) p
  LEFT JOIN proposal.comment c ON c.id::text = p.comment
  LEFT JOIN proposal.comment r ON r.id = c.parent
  LEFT JOIN LATERAL (
    SELECT x.person FROM jsonb_array_elements_text(coalesce(p.mentions, '[]')) AS x (person)
    WHERE NOT EXISTS (SELECT FROM person.person q WHERE q.address = x.person)
    LIMIT 1
  ) u ON true;
END;

-- proposal:comment:resolve: only a root is resolved or reopened; resolving a
-- reply is refused, naming its root.
CREATE FUNCTION proposal.resolves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL THEN 'no comment ' || coalesce(p.comment, 'is named')
    WHEN c.parent IS NOT NULL THEN 'comment ' || c.id || ' is a reply: resolve its root, comment ' || c.parent
  END
  FROM (SELECT payload ->> 'comment' AS comment) p
  LEFT JOIN proposal.comment c ON c.id::text = p.comment;
END;

-- proposal:comment:react: a reaction is one of core body's fixed six, to a
-- comment there is, and is what its payload names, the actor's own on or
-- off; it is refused where the comment's circle has `reactions` off
-- (`circle.setting_of`), naming the circle and the rule that turned them
-- off and what would turn them on. That the actor may discuss in the
-- proposal's circle is the power's guard's.
CREATE FUNCTION proposal.reacts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL THEN 'no comment ' || coalesce(p.comment, 'is named')
    WHEN p.emoji IS NULL OR p.emoji NOT IN ('👍', '❤️', '😄', '🎉', '👀', '🙏')
      THEN coalesce(p.emoji, 'nothing') || ' is no reaction: react with one of 👍 ❤️ 😄 🎉 👀 🙏'
    WHEN circle.setting_of(c.circle, 'reactions') = 'off'
      THEN 'reactions are off in ' || c.circle || coalesce(', by rule ' || s.policy || CASE s.set_by WHEN 'assembly' THEN ' of the assembly' ELSE '' END, '')
        || ': a rule turning them on, adopted by motion, lets a comment take them'
    WHEN p.turned IS NULL THEN 'a reaction is on or off'
    WHEN p.turned <> EXISTS (SELECT FROM proposal.reaction r WHERE r.comment = c.id AND r.person = cella.actor() AND r.emoji = p.emoji)
      THEN 'the reaction to comment ' || c.id || ' is not ' || CASE WHEN p.turned THEN 'on' ELSE 'off' END || ' as its payload names'
  END
  FROM (SELECT payload ->> 'comment' AS comment, payload ->> 'emoji' AS emoji, (payload ->> 'on')::boolean AS turned) p
  LEFT JOIN proposal.comment c ON c.id::text = p.comment
  LEFT JOIN LATERAL (SELECT x.policy, x.set_by FROM circle.settings(c.circle) x WHERE x.name = 'reactions') s ON true;
END;

-- proposal:comment:post, resolve and react: the owning circle of the
-- proposal the comment is on, read from the comment's proposal itself,
-- never from the payload: circle-person's guard judges the actor's
-- `discuss` over it.
CREATE FUNCTION proposal.owning_comment(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT t.circle FROM proposal.comment c JOIN proposal.proposal t ON t.id = c.proposal WHERE c.id::text = (owning_comment.payload ->> 'comment');
END;

SELECT circle_person.register_owning(op, 'proposal.owning_comment(jsonb)', 'proposal')
FROM unnest(ARRAY['proposal:comment:post', 'proposal:comment:resolve', 'proposal:comment:react']) AS op;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('proposal:comment:post', 'proposal.posts(jsonb)', 'proposal'),
  ('proposal:comment:resolve', 'proposal.resolves(jsonb)', 'proposal'),
  ('proposal:comment:react', 'proposal.reacts(jsonb)', 'proposal');

-- proposal:comment:post: the comment under the receipt its entry names, by
-- its actor on its day, in its proposal's circle, and each mention its entry
-- names in order; a reply reopens its root.
CREATE FUNCTION proposal.fold_comment_post(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  INSERT INTO proposal.comment (id, proposal, author, parent, text, posted)
  VALUES ((p ->> 'comment')::bigint, p ->> 'proposal', entry ->> 'actor', (p ->> 'parent')::bigint, p ->> 'text', (entry ->> 'date')::date);
  INSERT INTO proposal.mention (comment, n, person)
  SELECT (p ->> 'comment')::bigint, m.n, m.person
  FROM jsonb_array_elements_text(coalesce(p -> 'mentions', '[]')) WITH ORDINALITY AS m (person, n);
  UPDATE proposal.comment SET resolved = NULL WHERE id = (p ->> 'parent')::bigint AND resolved IS NOT NULL;
END
$$;

-- proposal:comment:resolve: the root resolved on the entry's day, or
-- reopened.
CREATE FUNCTION proposal.fold_comment_resolve(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE proposal.comment
  SET resolved = CASE WHEN (fold_comment_resolve.entry -> 'payload' ->> 'resolved')::boolean THEN (fold_comment_resolve.entry ->> 'date')::date END
  WHERE id = (fold_comment_resolve.entry -> 'payload' ->> 'comment')::bigint;
END;

-- proposal:comment:react: the actor's reaction to the comment its entry
-- names, on or off as it says.
CREATE FUNCTION proposal.fold_comment_react(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  IF (p ->> 'on')::boolean THEN
    INSERT INTO proposal.reaction (comment, person, emoji) VALUES ((p ->> 'comment')::bigint, entry ->> 'actor', p ->> 'emoji')
    ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM proposal.reaction WHERE comment = (p ->> 'comment')::bigint AND person = entry ->> 'actor' AND emoji = p ->> 'emoji';
  END IF;
END
$$;

SELECT cella.lets_fold('proposal:comment:post', 1, 'proposal.fold_comment_post(jsonb)', 'proposal');
SELECT cella.lets_fold('proposal:comment:resolve', 1, 'proposal.fold_comment_resolve(jsonb)', 'proposal');
SELECT cella.lets_fold('proposal:comment:react', 1, 'proposal.fold_comment_react(jsonb)', 'proposal');
