-- Sockets (architecture/plugins.md, "Attachments"): a core feat's command that
-- writes onto a record of any feat, as blob's attaches to one, allowed by
-- the record's own feat, its host, which plugs the socket for a kind of
-- its records by naming which of its own powers covers the write and how
-- a record of that kind is found. Org's core keeps the registry beside
-- the notary, as it keeps the reference index, so the core feat offering
-- a socket, the feats plugging it and circle-person's guard, which judges
-- the power, each reach it without reaching the others.

-- A socket a core feat offers every record, by its name, `attachments`,
-- and the command that writes through it, one op, the feat's own.
CREATE TABLE cella.socket (
  socket text PRIMARY KEY CHECK (socket ~ '^[a-z][a-z-]*$'),
  op text NOT NULL UNIQUE,
  owner text NOT NULL
);
REVOKE ALL ON cella.socket FROM PUBLIC;
GRANT SELECT ON cella.socket TO PUBLIC;

-- A socket plugged for a kind of record by the feat keeping it: the power
-- of its own whoever writes through the socket holds over the record, and
-- `holder`, a function `(id text) RETURNS jsonb` in its own schema giving
-- the record's owning circle and the person it concerns, `{ "circle":
-- …, "subject": … }`, or null for no such record.
CREATE TABLE cella.plug (
  socket text NOT NULL REFERENCES cella.socket,
  kind text NOT NULL CHECK (kind ~ '^[a-z][a-z0-9-]*$'),
  power text NOT NULL CHECK (power ~ '^[a-z][a-z-]*$'),
  holder regprocedure NOT NULL,
  owner text NOT NULL,
  PRIMARY KEY (socket, kind)
);
REVOKE ALL ON cella.plug FROM PUBLIC;
GRANT SELECT ON cella.plug TO PUBLIC;

-- Declares a socket and its command, a superuser's, from the migration of
-- the core feat offering it; again by the same feat, nothing changes, and
-- by another, it is refused, naming the feat that offers it.
CREATE FUNCTION cella.lets_socket(socket text, op text, owner text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  held text;
BEGIN
  INSERT INTO cella.socket (socket, op, owner) VALUES (lets_socket.socket, lets_socket.op, lets_socket.owner)
  ON CONFLICT ON CONSTRAINT socket_pkey DO NOTHING;
  SELECT s.owner INTO held FROM cella.socket s WHERE s.socket = lets_socket.socket AND s.op = lets_socket.op;
  IF held IS DISTINCT FROM lets_socket.owner THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s offers the socket %s, which another declared; a socket is declared once, by the core feat offering it', lets_socket.owner, lets_socket.socket);
  END IF;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.lets_socket(text, text, text) FROM PUBLIC;

-- Plugs a socket for a kind of record, a superuser's, from the migration
-- of the feat keeping it, by the core feat's own registration, which
-- calls it. The guards run `holder` as they judge, so one that is no
-- STABLE function `(id text) RETURNS jsonb` in `LANGUAGE sql` with a
-- `BEGIN ATOMIC` body is refused: what it reads is bound as it is
-- created. Plugged again by the same feat, its power and holder are
-- restated; by another, it is refused.
CREATE FUNCTION cella.lets_plug(socket text, kind text, power text, holder regprocedure, owner text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  held text;
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
    WHERE p.oid = lets_plug.holder AND p.pronargs = 1 AND p.proargtypes[0] = 'text'::regtype
      AND p.prorettype = 'jsonb'::regtype AND p.prokind = 'f' AND p.provolatile IN ('s', 'i')
      AND l.lanname = 'sql' AND p.prosqlbody IS NOT NULL) THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s finds its %s for the socket %s by %s, which is no STABLE LANGUAGE sql function (id text) RETURNS jsonb with a BEGIN ATOMIC body',
      lets_plug.owner, lets_plug.kind, lets_plug.socket, lets_plug.holder);
  END IF;
  INSERT INTO cella.plug (socket, kind, power, holder, owner)
  VALUES (lets_plug.socket, lets_plug.kind, lets_plug.power, lets_plug.holder, lets_plug.owner)
  ON CONFLICT ON CONSTRAINT plug_pkey DO NOTHING;
  SELECT p.owner INTO held FROM cella.plug p WHERE p.socket = lets_plug.socket AND p.kind = lets_plug.kind;
  IF held IS DISTINCT FROM lets_plug.owner THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s plugs the socket %s for %s, which %s keeps; a kind is plugged by the feat keeping it', lets_plug.owner, lets_plug.socket, lets_plug.kind, held);
  END IF;
  UPDATE cella.plug p SET power = lets_plug.power, holder = lets_plug.holder
  WHERE p.socket = lets_plug.socket AND p.kind = lets_plug.kind;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.lets_plug(text, text, text, regprocedure, text) FROM PUBLIC;

-- What the host of a record says of a write through a socket: the
-- socket the op writes through, the record's kind, the power its host
-- names, its owning circle and the person it concerns, as its holder
-- finds them; null where the op is no socket's or the record of a kind
-- that plugs none, and the circle null where there is no such record.
-- It runs as its caller, a guard or a write's transaction, which reads
-- the record as its holder does.
CREATE FUNCTION cella.host(op text, record text) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  p record;
  held jsonb;
  at integer := strpos(coalesce(host.record, ''), '/');
BEGIN
  IF at < 2 THEN
    RETURN NULL;
  END IF;
  SELECT x.socket, x.kind, x.power, f.proname, n.nspname INTO p
  FROM cella.socket s
  JOIN cella.plug x ON x.socket = s.socket
  JOIN pg_proc f ON f.oid = x.holder
  JOIN pg_namespace n ON n.oid = f.pronamespace
  WHERE s.op = host.op AND x.kind = left(host.record, at - 1);
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  EXECUTE format('SELECT %I.%I($1)', p.nspname, p.proname) INTO held USING substr(host.record, at + 1);
  RETURN jsonb_build_object('socket', p.socket, 'kind', p.kind, 'power', p.power,
                            'circle', held ->> 'circle', 'subject', held ->> 'subject');
END
$$;
