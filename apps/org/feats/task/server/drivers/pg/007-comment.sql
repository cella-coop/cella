-- Each guard's WHENs are task's rules, shared/models/rules.ts,
-- compiled by its driver, and its THENs their words, its reason and its
-- fix with the values it read; _tests/conformance.test.ts holds them
-- equal. A comment's mentions, in order, against those its payload names
-- are arrays, compared as `text[]`, which the builder has no term for:
-- that WHEN is its sqlOnly rule, by hand.

-- task:comment:post: the comment is the actor's own, and is what its
-- payload names: its task, its parent, its text and its mentions, each in
-- the order its text gives them. A reply answers a root: a reply to a
-- reply is refused, naming the root to reply to, as is a mention of no
-- one the coop knows. That the actor may discuss in the task's circle is
-- the power's guard's, over the task's own circle (`task.owning_comment`).
CREATE FUNCTION task.posts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL THEN 'no comment ' || coalesce(p.comment::text, 'none') || '. Name the comment the write posted.'
    WHEN r.parent IS NOT NULL THEN 'comment ' || coalesce(c.parent::text, 'none') || ' is a reply. Reply to its root, comment ' || coalesce(r.parent::text, 'none') || '.'
    WHEN u.person IS NOT NULL THEN 'a mention names no one the coop knows. Mention someone the picker offers.'
    WHEN c.author IS DISTINCT FROM cella.actor() THEN 'the actor may not post as another person, and a comment is its author''s own. Post as yourself.'
    WHEN c.task IS DISTINCT FROM p.task
      OR c.parent IS DISTINCT FROM p.parent
      OR c.text IS DISTINCT FROM p.text
      THEN 'comment ' || coalesce(c.id::text, 'none') || ' was posted otherwise than its payload names. Post it as the payload names it.'
    WHEN ARRAY(SELECT m.person FROM task.mention m WHERE m.comment = c.id ORDER BY m.n)
         IS DISTINCT FROM ARRAY(SELECT jsonb_array_elements_text(coalesce(p.mentions, '[]')))
      THEN 'comment ' || coalesce(c.id::text, 'none') || ' was posted otherwise than its payload names. Post it as the payload names it.'
  END
  FROM (
    SELECT payload ->> 'comment' AS comment, payload ->> 'task' AS task, (payload ->> 'parent')::bigint AS parent,
           payload ->> 'text' AS text, payload -> 'mentions' AS mentions
  ) p
  LEFT JOIN task.comment c ON c.id::text = p.comment
  LEFT JOIN task.comment r ON r.id = c.parent
  LEFT JOIN LATERAL (
    SELECT x.person FROM jsonb_array_elements_text(coalesce(p.mentions, '[]')) AS x (person)
    WHERE NOT EXISTS (SELECT FROM person.person q WHERE q.address = x.person)
    LIMIT 1
  ) u ON true;
END;

-- task:comment:resolve: only a root is resolved or reopened; resolving a
-- reply is refused, naming its root.
CREATE FUNCTION task.resolves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL THEN 'no comment ' || coalesce(p.comment::text, 'none') || '. Name a comment of the task.'
    WHEN c.parent IS NOT NULL THEN 'comment ' || coalesce(c.id::text, 'none') || ' is a reply. Resolve its root, comment ' || coalesce(c.parent::text, 'none') || '.'
  END
  FROM (SELECT payload ->> 'comment' AS comment) p
  LEFT JOIN task.comment c ON c.id::text = p.comment;
END;

-- task:comment:react: a reaction is one of core body's fixed six, to a
-- comment there is, and is what its payload names, the actor's own on or
-- off; it is refused where the comment's circle has `reactions` off
-- (`circle.setting_of`), naming the circle and the rule that turned them
-- off and what would turn them on. That the actor may discuss in the
-- task's circle is the power's guard's.
CREATE FUNCTION task.reacts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL THEN 'no comment ' || coalesce(p.comment::text, 'none') || '. Name a comment of the task.'
    WHEN p.emoji IS NULL OR p.emoji NOT IN ('👍', '❤️', '😄', '🎉', '👀', '🙏')
      THEN coalesce(p.emoji::text, 'none') || ' is no reaction. React with one of 👍 ❤️ 😄 🎉 👀 🙏.'
    WHEN circle.setting_of(c.circle, 'reactions') = 'off'
      THEN 'reactions are off in ' || coalesce(c.circle::text, 'none') || ', by rule ' || coalesce(s.policy::text, 'none') || '. Adopt a rule turning them on, by motion.'
    WHEN p.turned IS NULL THEN 'a reaction is on or off. Turn it on or off.'
    WHEN p.turned <> EXISTS (SELECT FROM task.reaction r WHERE r.comment = c.id AND r.person = cella.actor() AND r.emoji = p.emoji)
      THEN 'the reaction to comment ' || coalesce(c.id::text, 'none') || ' is not as its payload names. Turn it as the payload names.'
  END
  FROM (SELECT payload ->> 'comment' AS comment, payload ->> 'emoji' AS emoji, (payload ->> 'on')::boolean AS turned) p
  LEFT JOIN task.comment c ON c.id::text = p.comment
  LEFT JOIN LATERAL (SELECT x.policy, x.set_by FROM circle.settings(c.circle) x WHERE x.name = 'reactions') s ON true;
END;

-- task:comment:post, resolve and react: the owning circle of the task the
-- comment is on, read from the comment's task itself, never from the
-- payload: circle-person's guard judges the actor's `discuss` over it.
CREATE FUNCTION task.owning_comment(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT t.circle FROM task.comment c JOIN task.task t ON t.id = c.task WHERE c.id::text = (owning_comment.payload ->> 'comment');
END;

SELECT circle_person.register_owning(op, 'task.owning_comment(jsonb)', 'task')
FROM unnest(ARRAY['task:comment:post', 'task:comment:resolve', 'task:comment:react']) AS op;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('task:comment:post', 'task.posts(jsonb)', 'task'),
  ('task:comment:resolve', 'task.resolves(jsonb)', 'task'),
  ('task:comment:react', 'task.reacts(jsonb)', 'task');
