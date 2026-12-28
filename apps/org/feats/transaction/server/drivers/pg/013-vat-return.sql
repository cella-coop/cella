-- The VAT return (index.md, "VAT return"): its nine boxes for a period,
-- read from the entries dated in it through the journal's published
-- queries, as its reader reads them, in the base's minor units. The
-- jurisdiction data's `vatReturn` names the codes, by their first digits,
-- whose credits are its sales and whose debits its purchases; a
-- jurisdiction whose data holds none is refused by name. It leaves out a
-- filed return's clearing, which moves `vat-collected` and
-- `vat-deductible` into `vat-due`: an entry of its own, whose lines post
-- to those three accounts alone, which `clears` below holds. Every line
-- of an entry touching any other account stands, a supply's or a credit
-- note's posted with a payment among them, and a payment or repayment,
-- `vat-due` against the bank, touches no box. So boxes 1 and 4 read only
-- the VAT on the period's supplies, wherever a clearing is dated, and
-- boxes 6 and 7 read every entry. Boxes 2, 8 and 9 hold only Northern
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
      AND EXISTS (SELECT 1 FROM transaction.lines o WHERE o.entry = e.id AND o.account NOT IN (collected, deductible, due))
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

-- A filed return's clearing is an entry of its own: the journal refuses
-- one that moves `vat-collected` or `vat-deductible` into `vat-due`,
-- debiting `vat-collected` while it credits `vat-due` or crediting
-- `vat-deductible` while it debits `vat-due`, beside a line on any other
-- account, so the return, which leaves out a clearing's entry whole,
-- never leaves out a supply's or a credit note's VAT posted with it. A
-- jurisdiction whose chart maps no `vat-due` posts no clearing, and the
-- check passes. Deferred, as `balances` is, so an entry's lines may
-- arrive in several statements; it judges the whole entry, so it reads
-- every line as its owner, as `balances` does, and names the entry and
-- the other account, never a sum.
CREATE FUNCTION transaction.clears() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  codes jsonb := cella.jurisdiction_data('transaction') -> 'codes';
  collected text := codes ->> 'vat-collected';
  deductible text := codes ->> 'vat-deductible';
  due text := codes ->> 'vat-due';
  other text;
BEGIN
  IF due IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM transaction.line c JOIN transaction.line d ON d.entry = c.entry AND d.account = due
    WHERE c.entry = NEW.entry
      AND ((c.account = collected AND c.side = 'debit' AND d.side = 'credit')
        OR (c.account = deductible AND c.side = 'credit' AND d.side = 'debit'))
  ) THEN
    RETURN NULL;
  END IF;
  SELECT min(l.account) INTO other FROM transaction.line l
  WHERE l.entry = NEW.entry AND l.account NOT IN (collected, deductible, due);
  IF other IS NOT NULL THEN
    RAISE EXCEPTION '% moves vat-collected or vat-deductible into vat-due, as a filed VAT return''s clearing does, beside a line on %: post the clearing as an entry of its own, on %, % and % alone, and the rest as another entry', NEW.entry, other, collected, deductible, due
      USING ERRCODE = 'triggered_action_exception';
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER clears AFTER INSERT ON transaction.line
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION transaction.clears();
