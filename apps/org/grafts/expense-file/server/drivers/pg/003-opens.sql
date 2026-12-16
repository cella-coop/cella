-- Who opens a receipt beyond the person it concerns and who uploaded it:
-- whoever approves or reimburses expenses, the powers over what a receipt
-- records. Each is also a power that reads the class, so the file feat's
-- row-level policy lets its holder see the receipt, its name and its
-- bytes, as `opens` lets them open it. It reads the file through the
-- file feat's published `file.kept`.
CREATE FUNCTION expense_file.opens(id text, actor text) RETURNS boolean
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT coalesce(bool_or(circle_person.may(opens.actor, p.power, NULL, NULL, cella.verdict_date())), false)
  FROM file.kept f
  CROSS JOIN (VALUES ('approve-expense'), ('reimburse-expense')) p (power)
  WHERE f.id = opens.id AND f.class = 'expense-receipt';
END;

INSERT INTO cella.reading (what, key, power, owner) VALUES
  ('file', 'expense-receipt', 'approve-expense', 'expense-file'),
  ('file', 'expense-receipt', 'reimburse-expense', 'expense-file');
