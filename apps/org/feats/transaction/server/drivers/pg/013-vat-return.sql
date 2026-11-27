-- The VAT return (index.md, "VAT return"): its nine boxes for a period,
-- read from the entries dated in it through the journal's published
-- queries, as its reader reads them, in the base's minor units. The
-- jurisdiction data's `vatReturn` names the codes, by their first digits,
-- whose credits are its sales and whose debits its purchases; a
-- jurisdiction whose data holds none is refused by name. It leaves out a
-- filed return's clearing, which moves `vat-collected` and
-- `vat-deductible` into `vat-due`: in an entry posting to `vat-due`, the
-- lines that debit `vat-collected` or credit `vat-deductible`. Every other
-- line stands, a supply's in the same entry among them, and a payment or
-- repayment, `vat-due` against the bank, touches no box. So boxes 1 and 4
-- read only the VAT on the period's supplies, wherever a clearing is
-- dated, and boxes 6 and 7 read every entry. Boxes 2, 8 and 9 hold only Northern
-- Ireland's trade in goods with the EU, which a society of Great Britain
-- has none of.
CREATE FUNCTION transaction.vat_return(start date, finish date)
RETURNS TABLE (
  currency char(3),
  vat_due_sales bigint,
  vat_due_acquisitions bigint,
  total_vat_due bigint,
  vat_reclaimed bigint,
  net_vat_due bigint,
  total_sales bigint,
  total_purchases bigint,
  total_supplied bigint,
  total_acquisitions bigint
)
LANGUAGE plpgsql STABLE AS $$
DECLARE
  filed jsonb := cella.jurisdiction_data('transaction') -> 'vatReturn';
  collected text;
  deductible text;
  due text;
  outputs text[];
  inputs text[];
  charged bigint;
  reclaimed bigint;
  sold bigint;
  bought bigint;
BEGIN
  IF filed IS NULL THEN
    RAISE EXCEPTION 'the jurisdiction''s data files no VAT return from the journal: give it a vatReturn in transaction''s shared/models/jurisdictions';
  END IF;
  IF finish < start THEN
    RAISE EXCEPTION 'a VAT return''s period ends on % before it starts on %: name its first day, then its last', finish, start;
  END IF;
  collected := transaction.code('vat-collected');
  deductible := transaction.code('vat-deductible');
  due := transaction.code('vat-due');
  outputs := ARRAY(SELECT jsonb_array_elements_text(filed -> 'outputs') || '%');
  inputs := ARRAY(SELECT jsonb_array_elements_text(filed -> 'inputs') || '%');
  WITH moved AS (
    SELECT l.account, sum(CASE l.side WHEN 'credit' THEN cella.minor(l.amount) ELSE -cella.minor(l.amount) END) AS credited
    FROM transaction.lines l
    JOIN transaction.entries e ON e.id = l.entry
    WHERE e.date BETWEEN start AND finish
      AND NOT (
        ((l.account = collected AND l.side = 'debit') OR (l.account = deductible AND l.side = 'credit'))
        AND EXISTS (SELECT 1 FROM transaction.lines d WHERE d.entry = e.id AND d.account = due)
      )
    GROUP BY l.account
  )
  SELECT
    coalesce(sum(m.credited) FILTER (WHERE m.account = collected), 0),
    coalesce(-sum(m.credited) FILTER (WHERE m.account = deductible), 0),
    coalesce(sum(m.credited) FILTER (WHERE m.account LIKE ANY (outputs)), 0),
    coalesce(-sum(m.credited) FILTER (WHERE m.account LIKE ANY (inputs)), 0)
  INTO charged, reclaimed, sold, bought
  FROM moved m;
  RETURN QUERY SELECT
    cella.base()::char(3),
    charged,
    0::bigint,
    charged,
    reclaimed,
    abs(charged - reclaimed),
    sold,
    bought,
    0::bigint,
    0::bigint;
END
$$;

GRANT EXECUTE ON FUNCTION transaction.vat_return(date, date) TO cella_app;
