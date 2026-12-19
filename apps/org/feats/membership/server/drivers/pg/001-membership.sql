CREATE SCHEMA membership;

-- A person's membership, by their address: invited, then a member,
-- suspended or exited, and the shares they hold. Who they are is the
-- person's, the core this feat nests in.
CREATE TABLE membership.member (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  address text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('invited', 'active', 'suspended', 'exited')),
  since date,
  shares integer NOT NULL DEFAULT 0 CHECK (shares >= 0)
);

-- A membership moves only along its lifecycle, each move once; anything
-- else is refused whatever wrote it. It fires by the columns an update
-- sets, not by the values it changes, so a status set to the one it holds
-- is refused as made already, even on the day of the move, its reason
-- naming no one, as the guards' do, since a carried one is forgone in
-- the log with it.
CREATE FUNCTION membership.moves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> OLD.status AND (OLD.status, NEW.status) NOT IN (
    ('invited', 'active'), ('active', 'suspended'), ('suspended', 'active'),
    ('active', 'exited'), ('suspended', 'exited')
  ) THEN
    RAISE EXCEPTION 'the member is %, and cannot become %', OLD.status, NEW.status
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  IF NEW.status = OLD.status THEN
    RAISE EXCEPTION 'the member is % already%', OLD.status,
      coalesce(', since ' || CASE OLD.status WHEN 'suspended' THEN OLD.suspended WHEN 'exited' THEN OLD.exited WHEN 'active' THEN OLD.since ELSE OLD.invited END, '')
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER moves BEFORE UPDATE OF status ON membership.member
  FOR EACH ROW EXECUTE FUNCTION membership.moves();

-- Each guard's WHENs are membership's rules, shared/models/rules.ts,
-- compiled by its driver; _tests/conformance.test.ts holds them
-- equal.

-- membership:member:admit — the write left the member active, since the
-- verdict date, holding shares.
CREATE FUNCTION membership.admitted(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN m.address IS NULL THEN 'no such member. Name a member the coop holds.'
    WHEN m.status <> 'active' THEN 'the write left the member ' || coalesce(m.status::text, 'none') || ', not active. Admit someone invited.'
    WHEN m.since IS DISTINCT FROM cella.verdict_date() THEN 'the write did not admit the member on its day. Admit someone invited.'
    WHEN m.shares = 0 THEN 'a member holds shares. Admit them with their shares.'
  END
  FROM (SELECT payload ->> 'member' AS address) p
  LEFT JOIN membership.member m ON m.address = p.address;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES ('membership:member:admit', 'membership.admitted(jsonb)', 'membership');

GRANT USAGE ON SCHEMA membership TO cella_app;
GRANT SELECT, INSERT, UPDATE ON membership.member TO cella_app;
