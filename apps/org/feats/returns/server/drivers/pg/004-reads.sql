-- Who reads a worker's part of the work share, and so their statement: the
-- worker, and whoever distributes the surplus. A distribution's shares,
-- the reserves' and the work share's whole, stay everyone's. A write's
-- transaction sees every part.
INSERT INTO cella.reading (what, key, power, owner) VALUES
  ('returns', NULL, 'distribute-surplus', 'returns');

ALTER TABLE returns.part ENABLE ROW LEVEL SECURITY;

DROP POLICY circle ON returns.part;
CREATE POLICY reads ON returns.part FOR SELECT TO cella_app USING ((SELECT cella.sees('returns')) OR circle = ANY ((SELECT cella.circles('returns'))::text[]) OR worker = cella.reader() OR cella.reaches('returns', worker));
CREATE POLICY guards ON returns.part FOR SELECT TO cella_guards USING (true);
CREATE POLICY writes ON returns.part FOR INSERT TO cella_app WITH CHECK (true);

ALTER VIEW returns.statement SET (security_invoker = true);
