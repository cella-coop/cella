-- The queries the grafts joining motion read it through, each a view
-- reading as its reader, under the tables' own row-level policies, so a
-- graft's read shows a motion only to whoever reads it; a guard, run as
-- cella_guards, reads the whole through them (architecture/grafts.md,
-- "Permission propagation").

-- Each motion, its procedure and its days.
CREATE VIEW motion.docket WITH (security_invoker = true) AS
SELECT t.id, t.circle, t.author, t.proposer, t.title, t.method, t.proposed, t.deadline, t.body, t.closed, t.cutoff, t.procedure, t.ballot
FROM motion.motion t;

-- What each motion decides, an action a row, in the order it was put:
-- the option it belongs to, none where it is the motion's own, and
-- whether it runs should its motion carry, being the motion's own or of
-- the option it chooses (`motion.chosen`).
CREATE VIEW motion.actions WITH (security_invoker = true) AS
SELECT t.circle, t.motion, t.n, t.kind, t.args, t.option,
       t.option IS NULL OR t.option IS NOT DISTINCT FROM motion.chosen(t.motion) AS runs
FROM motion.action t;

-- The options each motion weighs, an option a row, in the order put: its
-- text, its link, the version it pins and that version's hash, or the
-- attachment it names.
CREATE VIEW motion.options WITH (security_invoker = true) AS
SELECT t.circle, t.motion, t.n, t.text, t.link, t.version, t.hash, t.attachment
FROM motion.option t;

-- Each message posted on a motion.
CREATE VIEW motion.messages WITH (security_invoker = true) AS
SELECT t.circle, t.receipt, t.motion, t.member, t.reply, t.body, t.mentions, t.links, t.at
FROM motion.message t;

-- Each procedure a motion follows: its method, share and quorum.
CREATE VIEW motion.followed WITH (security_invoker = true) AS
SELECT t.id, t.label, t.method, t.share_num, t.share_den, t.quorum_num, t.quorum_den, t.policy, t.ballot
FROM motion.procedure t;

-- Each stance received on a motion.
CREATE VIEW motion.votes WITH (security_invoker = true) AS
SELECT t.circle, t.receipt, t.motion, t.member, t.stance, t.at
FROM motion.vote t;

-- Each motion's roll, the members whose stances count.
CREATE VIEW motion.rolls WITH (security_invoker = true) AS
SELECT t.circle, t.motion, t.member, t.veto
FROM motion.roll t;

GRANT SELECT ON motion.docket, motion.actions, motion.options, motion.messages, motion.followed, motion.votes, motion.rolls TO cella_app, cella_guards;

-- Who each closed motion counted: the people of its roll whose seat
-- counted when it closed.
CREATE VIEW motion.tallied WITH (security_invoker = true) AS
SELECT t.circle, t.motion, t.member
FROM motion.counted t;

COMMENT ON VIEW motion.tallied IS 'query: who each closed motion counted, the people of its roll whose seat counted at its close';

GRANT SELECT ON motion.tallied TO cella_app, cella_guards;
