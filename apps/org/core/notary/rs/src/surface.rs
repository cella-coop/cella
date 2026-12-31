//! The extension's whole SQL surface, in one place. Every type, function,
//! aggregate, operator, cast and table `cella` exposes is declared here and
//! nowhere else; each is a thin wrapper over `cella-guards` or the notary's
//! plumbing, so a second binding (`PGlite`, a future runtime) wraps this list.
//!
//! | SQL | Kind | Wraps |
//! |---|---|---|
//! | `cella.amount` | type, with `=`, `<>`, `<`, `<=`, `>`, `>=`, `+` and casts from `bigint`, to `numeric` | `Amount` |
//! | `cella.amount(bigint)`, `cella.minor(amount)` | functions | `Amount::new`, `Amount::cents` |
//! | `cella.allocate(amount, bigint[])` | function | `allocate` |
//! | `cella.digest(text)`, `cella.digest(bytea)` | functions | `digest`, BLAKE3 of the UTF-8 text or the bytes |
//! | `cella.lthash(text)`, `cella.lthash_add(bytea, bytea)`, `cella.lthash_times(bytea, bigint)`, `cella.lthash_zero()`, `cella.lthash_sum(bytea)` | functions, aggregate | `multiset`: an element's `LtHash16`, the sum of two, a hash times a count, the empty multiset's, and the sum over rows, a null the empty multiset |
//! | `cella.document_canonical(bytea)`, `cella.document_hash(bytea)`, `cella.document_text(bytea)` | functions | `document::canonical`, `document::hash`, `document::plain`, over a Loro snapshot |
//! | `cella.consent(member, stance, receipt)` | aggregate | `Tally::consent` |
//! | `cella.majority(member, stance, receipt)` | aggregate | `Tally::majority` |
//! | `cella.share(member, stance, receipt, num, den)` | aggregate | `Tally::share` |
//! | `cella.verdict_date()` | function | the transaction's verdict date |
//! | `cella.receipt()` | function | the transaction's receipt number |
//! | `cella.begin(op, actor, signed)` | function | opens a write once its signature and nonce check: the transaction may write the registered state tables, reads as a write's where the keyring holds its device and commits only with its verdict |
//! | `cella.rehearse(op, actor, device)` | function | opens a dry run's write, unsigned: its state may be written, it reads as its reader and no `submit` settles it |
//! | `cella.begin_as_scope(op, request)` | function | opens the scope's own write: signs the request as the scope with the key in office, on an op `cella.scope_acts` lists alone, begins it as `begin` does and returns the envelope `submit` takes |
//! | `cella.writing()` | function | whether this transaction reads as a write's: one `begin` opened, its signature checked and its device the keyring's |
//! | `cella.submit(op, payload, actor, signed)` | function | checks the write was begun, the member's signature, that the payload restates the request where it carries the same field, the device and the nonce, runs the op's guards, signs the receipt and appends the verdict |
//! | `cella.item(place)` | function | opens the item at `place` of the call begun, first in its own savepoint: the rows the trigger counts until it is judged are its |
//! | `cella.judge(payload)` | function | judges the item its savepoint opened, last in that savepoint: under the head lock, commits its personal values and runs the op's guards on it |
//! | `cella.submit(op, items, refused, actor, signed, atomic)` | function | settles a call of several items as one entry, signed once: each applied item one `judge` accepted, each refused one kept with its reason and fix under `$call`; an atomic call with a refusal, or one with nothing applied, refused whole |
//! | `cella.follow(op, payload, cause)` | function | appends an effect of the write begun, on the authority of an entry it appended, `log::may_follow`, and runs the op's guards |
//! | `cella.forgo(op, cause, why)` | function | records an effect forgone, citing an entry the write appended |
//! | `cella.begin_import(key, source, slices)` | function | opens an import: the batch `cella.open_import` opens under the key's mandate, the state tables of its slices alone written until it commits with its batch |
//! | `cella.submit_import(batch)` | function | appends the import's batch in one go, each entry signed by the import key, checked for its shape and its provenance (`import::provenance`), judged by no guard |
//! | `cella.cause()` | function | the entry the effect being judged follows, for guards |
//! | `cella.action()`, `cella.actor()`, `cella.device()` | functions | the action being judged, for guards |
//! | `cella.by_scope()` | function | whether the write being judged is the scope's own, for guards |
//! | `cella.verify_log()` | function | `log::Chain` over the whole log and its receipts, each under the signer that names it, and each write's effects, and each signed head by the signatures whose algorithms it knows, a page at a time |
//! | `cella.verify_log(after)` | function | the same from entry `after`'s hash, a checkpoint's, over the entries after it |
//! | `cella.signed(n, request)` | function, the owner's | `sign::request_digest`: whether a request is what receipt `n`'s member signed, under the salt it keeps |
//! | `cella.notary_key()` | function | the scope's public key, from `cella.key_file` |
//! | `cella.head`, `cella.log`, `cella.receipt`, `cella.receipt_seq` | tables, sequence | the log and its signed receipts |
//! | `cella.about(op, form)`, `log_about` | function, index | the ids of the records an entry is about, as text, and the log's index of them |
//! | `cella.signer` | table | every key the notary has signed with, by id, the algorithm each signs in and the first entry each signed |
//! | `cella.signer_key`, `cella.signed_head` | tables | the keys a signer holds beside its own Ed25519 key, each named by its algorithm, its ML-DSA-65 key among them; and every `cella.head_every` entries, the chain's head signed by the key in office in each algorithm it holds, beside the log and outside its hashes |
//! | `cella.guard`, `cella.guard_text`, `cella.keyring`, `cella.power`, `cella.follows`, `cella.lets_follow(cause, op, owner, required)` | tables, function | the registries: guards per op, the keyring, the power each op needs, which op may follow which as its effect and whether its cause requires it |
//! | `cella.event_version`, `cella.lets_version(op, event, version)` | table, function | the version of each domain event an op makes, which the notary stamps on each entry of the op as `$v` |
//! | `cella.enrols`, `cella.lets_enrol(op)` | table, function | the ops whose write enrols the device that signs it: begun with a device the keyring does not hold yet, it reads as its reader |
//! | `cella.scope_acts`, `cella.lets_scope_act(op)` | table, function | the ops the scope signs itself with its key in office; `begin` and `submit` refuse its key on any other |
//! | `cella.state`, `cella.notarise(tab)`, `cella.notarised()` | table, function, trigger | the registered state tables, each refusing a row no begun transaction writes |
//! | `cella.span` | table | the registry of the one function naming the slices an entry may write, which the notary asks at commit |
//! | `cella.retention`, `cella.personal` | tables | the retention classes and their clocks; the columns holding personal data, each feat's own |
//! | `cella.redact(subject, class)` | function, the owner's | redacts a subject's columns of a class in the read models |
//! | `vault.key`, `vault.secret`, `vault.erased`, `vault.swept` | tables, the owner's but `erased` | sealed keys, each naming its wrap key by id, the salts and sealed values that open commitments, erasures, sweeps |
//! | `cella.opened(n)` | function | an entry's logged payload, its commitments opened from the vault |
//! | `cella.redacting()` | function | whether the notary is redacting, or a fold replaying its redaction (`cella.fold_redacting`), for a feat's trigger that keeps a row fixed |
//! | `cella.vault_sweep()` | function, a superuser's | restricted data erased once its clock runs out |
//! | `cella.vault_rewrap()` | function, a superuser's | every vault key sealed under the current wrap key, those naming the previous one moved and naming the current one |
//! | `cella.vault_reerase(erasures)` | function, a superuser's | each erasure of a backup's list the restored vault lacks, carried out again |

use crate::{notary, vault};
use cella_guards::{Amount as Minor, Tally};
use pgrx::prelude::*;
use pgrx::{InOutFuncs, JsonB, StringInfo};
use serde::{Deserialize, Serialize};
use std::ffi::CStr;

fn refuse(e: &cella_guards::Error) -> ! {
    ereport!(ERROR, PgSqlErrorCode::ERRCODE_DATA_EXCEPTION, e.to_string());
}

fn refuse_text(why: &str) -> ! {
    ereport!(
        ERROR,
        PgSqlErrorCode::ERRCODE_DATA_EXCEPTION,
        why.to_string()
    );
}

// Amounts: positive minor units of the currency their document carries.
// Balances are numeric, derived. The type's text is its minor units, so
// `'1250'::cella.amount` is 12.50 in a currency of two minor digits; a
// decimal is read and written by its currency's exponent, from
// `cella.currency`.

#[derive(
    Copy,
    Clone,
    Debug,
    PartialEq,
    Eq,
    PartialOrd,
    Ord,
    Hash,
    Serialize,
    Deserialize,
    PostgresType,
    PostgresEq,
    PostgresOrd,
)]
#[inoutfuncs]
pub struct Amount {
    // Stored under its 0.13 name, so an amount a database upgraded in
    // place holds reads as it was written.
    #[serde(rename = "cents")]
    minor: i64,
}

impl Amount {
    fn of(minor: i64) -> Self {
        let a = Minor::new(minor).unwrap_or_else(|e| refuse(&e));
        Self { minor: a.minor() }
    }

    fn primitive(self) -> Minor {
        Minor::new(self.minor).unwrap_or_else(|e| refuse(&e))
    }
}

impl InOutFuncs for Amount {
    fn input(input: &CStr) -> Self {
        let typed = input.to_str().unwrap_or("");
        match typed.trim().parse::<i64>() {
            Ok(minor) => Self::of(minor),
            Err(_) => refuse_text(&format!(
                "an amount's text is its minor units, a whole number such as 1250 for 12.50 EUR, not {typed:?}; read a decimal with cella.parse(typed, currency)"
            )),
        }
    }

    fn output(&self, buffer: &mut StringInfo) {
        buffer.push_str(&self.primitive().to_string());
    }
}

#[pg_extern(immutable, parallel_safe)]
fn amount(minor: i64) -> Amount {
    Amount::of(minor)
}

#[pg_extern(immutable, parallel_safe)]
fn minor(a: Amount) -> i64 {
    a.minor
}

// `cella.cents(amount)`, as every version before 0.14.0 binds it: the
// earlier library's symbol for `cella.minor`, which every build keeps so
// that each earlier version installs on it and updates, as a host's
// package does. It declares no SQL.
#[pg_extern(immutable, parallel_safe, sql = false)]
fn cents(a: Amount) -> i64 {
    a.minor
}

fn exponent(e: i16) -> u8 {
    u8::try_from(e).unwrap_or_else(|_| refuse(&cella_guards::Error::Exponent(u8::MAX)))
}

// A decimal string in signed minor units at an exponent, and back; the
// SQL wrappers `cella.parse` and `cella.decimal` read the exponent of a
// currency from `cella.currency`.
#[pg_extern(immutable, parallel_safe)]
fn parse_minor(typed: &str, places: i16) -> i64 {
    cella_guards::parse_minor(typed, exponent(places)).unwrap_or_else(|e| refuse(&e))
}

#[pg_extern(immutable, parallel_safe)]
fn decimal_minor(minor: i64, places: i16) -> String {
    cella_guards::decimal(minor, exponent(places)).unwrap_or_else(|e| refuse(&e))
}

#[pg_operator(immutable, parallel_safe)]
#[opname(+)]
fn amount_add(a: Amount, b: Amount) -> Amount {
    let sum = a
        .primitive()
        .checked_add(b.primitive())
        .unwrap_or_else(|e| refuse(&e));
    Amount { minor: sum.minor() }
}

#[pg_extern(immutable, parallel_safe)]
fn allocate(total: Amount, weights: Vec<i64>) -> Vec<i64> {
    cella_guards::allocate(total.primitive(), &weights).unwrap_or_else(|e| refuse(&e))
}

#[pg_extern(immutable, parallel_safe, name = "digest")]
fn digest_text(text: &str) -> Vec<u8> {
    cella_guards::digest(text.as_bytes()).to_vec()
}

#[pg_extern(immutable, parallel_safe, name = "digest")]
fn digest_bytes(bytes: &[u8]) -> Vec<u8> {
    cella_guards::digest(bytes).to_vec()
}

// The multiset hash a fold keeps of each state table, LtHash16
// (`cella_guards::multiset`): an element's hash, the sum of two, a hash
// times a count, `-1` its inverse, and the empty multiset's; the
// aggregate `cella.lthash_sum` is their sum over rows.

fn width(e: &cella_guards::multiset::Width) -> ! {
    ereport!(ERROR, PgSqlErrorCode::ERRCODE_DATA_EXCEPTION, e.to_string());
}

#[pg_extern(immutable, parallel_safe)]
fn lthash(element: &str) -> Vec<u8> {
    cella_guards::multiset::element(element.as_bytes())
}

// A null is the empty multiset, so the aggregate starts from none.
#[pg_extern(immutable, parallel_safe)]
fn lthash_add(a: Option<&[u8]>, b: Option<&[u8]>) -> Option<Vec<u8>> {
    match (a, b) {
        (None, None) => None,
        (Some(h), None) | (None, Some(h)) => Some(h.to_vec()),
        (Some(a), Some(b)) => Some(cella_guards::multiset::add(a, b).unwrap_or_else(|e| width(&e))),
    }
}

#[pg_extern(immutable, parallel_safe)]
fn lthash_times(a: &[u8], k: i64) -> Vec<u8> {
    cella_guards::multiset::times(a, k).unwrap_or_else(|e| width(&e))
}

#[pg_extern(immutable, parallel_safe)]
fn lthash_zero() -> Vec<u8> {
    cella_guards::multiset::zero()
}

extension_sql!(
    r"
CREATE AGGREGATE cella.lthash_sum(bytea) (SFUNC = cella.lthash_add, STYPE = bytea, PARALLEL = SAFE);
",
    name = "lthash_sum",
    requires = [lthash_add],
);

// Documents: the canonical JSON of a Loro snapshot's block tree, its
// BLAKE3, and its plain text. Deterministic for a pinned `loro`, so a
// generated column may hold them.

#[pg_extern(immutable, parallel_safe)]
fn document_canonical(snapshot: &[u8]) -> String {
    cella_guards::document::canonical(snapshot).unwrap_or_else(|e| refuse(&e))
}

#[pg_extern(immutable, parallel_safe)]
fn document_hash(snapshot: &[u8]) -> Vec<u8> {
    cella_guards::document::hash(snapshot)
        .unwrap_or_else(|e| refuse(&e))
        .to_vec()
}

#[pg_extern(immutable, parallel_safe)]
fn document_text(snapshot: &[u8]) -> String {
    cella_guards::document::plain(snapshot).unwrap_or_else(|e| refuse(&e))
}

// The currencies: each ISO 4217 code and its exponent, the number of minor
// digits an amount in it has. The notary's own reference, which no write
// changes: a new version's upgrade script adds a code ISO adds.
extension_sql!(
    r"
CREATE TABLE cella.currency (
    code char(3) PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
    exponent smallint NOT NULL CHECK (exponent BETWEEN 0 AND 4)
);
INSERT INTO cella.currency (code, exponent)
SELECT c, 2 FROM unnest(ARRAY[
    'AED','AFN','ALL','AMD','AOA','ARS','AUD','AWG','AZN','BAM','BBD','BDT','BGN','BMD','BND','BOB',
    'BRL','BSD','BTN','BWP','BYN','BZD','CAD','CDF','CHF','CNY','COP','CRC','CUP','CVE','CZK','DKK',
    'DOP','DZD','EGP','ERN','ETB','EUR','FJD','FKP','GBP','GEL','GHS','GIP','GMD','GTQ','GYD','HKD',
    'HNL','HTG','HUF','IDR','ILS','INR','IRR','JMD','KES','KGS','KHR','KPW','KYD','KZT','LAK','LBP',
    'LKR','LRD','LSL','MAD','MDL','MGA','MKD','MMK','MNT','MOP','MRU','MUR','MVR','MWK','MXN','MYR',
    'MZN','NAD','NGN','NIO','NOK','NPR','NZD','PAB','PEN','PGK','PHP','PKR','PLN','QAR','RON','RSD',
    'RUB','SAR','SBD','SCR','SDG','SEK','SGD','SHP','SLE','SOS','SRD','SSP','STN','SVC','SYP','SZL',
    'THB','TJS','TMT','TOP','TRY','TTD','TWD','TZS','UAH','USD','UYU','UZS','VES','WST','XCD','XCG',
    'YER','ZAR','ZMW','ZWG']) c
UNION ALL
SELECT c, 0 FROM unnest(ARRAY[
    'BIF','CLP','DJF','GNF','ISK','JPY','KMF','KRW','PYG','RWF','UGX','VND','VUV','XAF','XOF','XPF']) c
UNION ALL
SELECT c, 3 FROM unnest(ARRAY['BHD','IQD','JOD','KWD','LYD','OMR','TND']) c
UNION ALL
SELECT c, 4 FROM unnest(ARRAY['CLF','UYW']) c;
REVOKE ALL ON cella.currency FROM PUBLIC;
GRANT SELECT ON cella.currency TO PUBLIC;

-- A currency's exponent; refused for a code the table does not hold.
CREATE FUNCTION cella.exponent(currency text) RETURNS smallint
LANGUAGE plpgsql STABLE PARALLEL SAFE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  e smallint;
BEGIN
  SELECT c.exponent INTO e FROM cella.currency c WHERE c.code = exponent.currency;
  IF e IS NULL THEN
    RAISE EXCEPTION 'cella: % is no currency ISO 4217 names; write its three-letter code, such as EUR', currency
      USING ERRCODE = 'data_exception';
  END IF;
  RETURN e;
END
$$;

-- A decimal string in a currency, `12.50` in EUR, as signed minor units,
-- refused past the currency's minor digits, never rounded; and minor units
-- back as the decimal.
CREATE FUNCTION cella.parse(typed text, currency text) RETURNS bigint
    STABLE PARALLEL SAFE LANGUAGE sql
    RETURN cella.parse_minor(typed, cella.exponent(currency));
CREATE FUNCTION cella.decimal(minor bigint, currency text) RETURNS text
    STABLE PARALLEL SAFE LANGUAGE sql
    RETURN cella.decimal_minor(minor, cella.exponent(currency));

-- An amount's value in its currency's major units, exact: 1250 in EUR is
-- 12.50, in ISK 1250.
CREATE FUNCTION cella.to_numeric(a cella.amount, currency text) RETURNS numeric
    STABLE PARALLEL SAFE LANGUAGE sql
    RETURN round(cella.minor(a)::numeric / (10::numeric ^ cella.exponent(currency)), cella.exponent(currency));
CREATE CAST (bigint AS cella.amount) WITH FUNCTION cella.amount(bigint);
",
    name = "amount_casts",
    requires = [
        Amount,
        amount,
        minor,
        amount_add,
        parse_minor,
        decimal_minor
    ],
);

// Stance folds. The state keeps every row; the fold in finalize picks each
// member's highest receipt, so no ORDER BY is needed or honoured.

#[derive(Clone, Default, Debug, Serialize, Deserialize, PostgresType)]
pub struct Votes {
    rows: Vec<(String, String, i64)>,
}

impl Votes {
    fn tally(&self) -> Tally {
        let mut t = Tally::default();
        for (member, stance, receipt) in &self.rows {
            t.record(member, stance, *receipt)
                .unwrap_or_else(|e| refuse(&e));
        }
        t
    }
}

#[derive(AggregateName)]
#[aggregate_name = "consent"]
pub struct Consent;

#[pg_aggregate]
impl Aggregate<Consent> for Consent {
    type State = Votes;
    type Args = (
        name!(member, String),
        name!(stance, String),
        name!(receipt, i64),
    );
    type Finalize = bool;
    const INITIAL_CONDITION: Option<&'static str> = Some(r#"{"rows":[]}"#);

    #[pgrx(immutable, parallel_safe)]
    fn state(
        mut current: Self::State,
        (member, stance, receipt): Self::Args,
        _: pg_sys::FunctionCallInfo,
    ) -> Self::State {
        current.rows.push((member, stance, receipt));
        current
    }

    #[pgrx(immutable, parallel_safe)]
    fn finalize(
        current: Self::State,
        _: Self::OrderedSetArgs,
        _: pg_sys::FunctionCallInfo,
    ) -> Self::Finalize {
        current.tally().consent().unwrap_or_else(|e| refuse(&e))
    }
}

#[derive(AggregateName)]
#[aggregate_name = "majority"]
pub struct Majority;

#[pg_aggregate]
impl Aggregate<Majority> for Majority {
    type State = Votes;
    type Args = (
        name!(member, String),
        name!(stance, String),
        name!(receipt, i64),
    );
    type Finalize = bool;
    const INITIAL_CONDITION: Option<&'static str> = Some(r#"{"rows":[]}"#);

    #[pgrx(immutable, parallel_safe)]
    fn state(
        mut current: Self::State,
        (member, stance, receipt): Self::Args,
        _: pg_sys::FunctionCallInfo,
    ) -> Self::State {
        current.rows.push((member, stance, receipt));
        current
    }

    #[pgrx(immutable, parallel_safe)]
    fn finalize(
        current: Self::State,
        _: Self::OrderedSetArgs,
        _: pg_sys::FunctionCallInfo,
    ) -> Self::Finalize {
        current.tally().majority().unwrap_or_else(|e| refuse(&e))
    }
}

// A share of the votes cast, the fraction given with each row: the
// procedure's, the same on every row of a motion. With no rows no one
// is for, so the fold fails before the fraction is needed.
#[derive(Clone, Default, Debug, Serialize, Deserialize, PostgresType)]
pub struct Shares {
    votes: Votes,
    of: Option<(i64, i64)>,
}

#[derive(AggregateName)]
#[aggregate_name = "share"]
pub struct Share;

#[pg_aggregate]
impl Aggregate<Share> for Share {
    type State = Shares;
    type Args = (
        name!(member, String),
        name!(stance, String),
        name!(receipt, i64),
        name!(num, i64),
        name!(den, i64),
    );
    type Finalize = bool;
    const INITIAL_CONDITION: Option<&'static str> = Some(r#"{"votes":{"rows":[]},"of":null}"#);

    #[pgrx(immutable, parallel_safe)]
    fn state(
        mut current: Self::State,
        (member, stance, receipt, num, den): Self::Args,
        _: pg_sys::FunctionCallInfo,
    ) -> Self::State {
        if current.of.is_some_and(|of| of != (num, den)) {
            ereport!(
                ERROR,
                PgSqlErrorCode::ERRCODE_DATA_EXCEPTION,
                "a share of the votes is one fraction for every stance"
            );
        }
        current.of = Some((num, den));
        current.votes.rows.push((member, stance, receipt));
        current
    }

    #[pgrx(immutable, parallel_safe)]
    fn finalize(
        current: Self::State,
        _: Self::OrderedSetArgs,
        _: pg_sys::FunctionCallInfo,
    ) -> Self::Finalize {
        match current.of {
            Some((num, den)) => current
                .votes
                .tally()
                .share(num, den)
                .unwrap_or_else(|e| refuse(&e)),
            None => false,
        }
    }
}

// The notary: the log, numbered from a locked head row, each entry naming
// its signed receipt; the guard registry, whose guards submit runs for an op,
// each returning NULL to accept or a reason to refuse; the keyring, the one
// function that says whether a device is an actor's current key; and the
// power each op needs, which a graft's guard reads. Only these functions
// write the log and the receipts; migrations register; everyone reads.
// The head row is made by the first write, not here, so a dump of the
// head restores into a fresh install; every key the notary signed with is
// kept in `cella.signer`, each naming the algorithm it signs in, and
// each receipt and entry names its own. A receipt keeps the salt of the
// request its member signed and the algorithm its device signed on, outside
// its hash, which holds the salted digest and the signature already; the salt is the owner's, as
// everyone else could confirm a guess of the request with it. A receipt
// keeps the entry that names it, which the notary writes with it under the
// head's lock, so one no entry names has none, and the index of those
// finds it without reading the receipts that do. The log's index of its
// actions lets the fold list the actions it holds an index probe each,
// never reading the log.

extension_sql!(
    r"
CREATE TABLE cella.head (
    one boolean PRIMARY KEY DEFAULT true CHECK (one),
    n bigint NOT NULL,
    hash bytea NOT NULL
);
CREATE TABLE cella.signer (
    id integer PRIMARY KEY CHECK (id > 0),
    public bytea NOT NULL UNIQUE,
    since bigint NOT NULL UNIQUE CHECK (since > 0),
    algorithm text NOT NULL CHECK (algorithm ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE TABLE cella.receipt (
    n bigint PRIMARY KEY,
    op text NOT NULL,
    actor text NOT NULL,
    device bytea NOT NULL,
    nonce text NOT NULL,
    request bytea NOT NULL,
    signature bytea NOT NULL,
    payload bytea NOT NULL,
    at text NOT NULL,
    hash bytea NOT NULL,
    sig bytea NOT NULL,
    UNIQUE (device, nonce),
    key integer NOT NULL REFERENCES cella.signer,
    salt text,
    entry bigint UNIQUE,
    alg text NOT NULL CHECK (alg IN ('ed25519', 'p256'))
);
CREATE INDEX receipt_unnamed ON cella.receipt (n) WHERE entry IS NULL;
CREATE TABLE cella.log (
    n bigint PRIMARY KEY,
    op text NOT NULL,
    actor text NOT NULL,
    date date NOT NULL,
    payload bytea NOT NULL,
    form jsonb NOT NULL,
    receipt bigint UNIQUE REFERENCES cella.receipt,
    guards jsonb NOT NULL,
    prev bytea NOT NULL,
    hash bytea NOT NULL,
    sig bytea NOT NULL,
    key integer NOT NULL REFERENCES cella.signer,
    cause bigint REFERENCES cella.log,
    cause_hash bytea,
    settled boolean NOT NULL DEFAULT true,
    CONSTRAINT log_basis CHECK (CASE WHEN cause IS NULL THEN receipt IS NOT NULL AND cause_hash IS NULL AND settled
                                     ELSE receipt IS NULL AND cause < n AND length(cause_hash) = 32 END)
);
CREATE INDEX log_op ON cella.log (op);
CREATE TABLE cella.guard (
    op text NOT NULL,
    fn regprocedure NOT NULL,
    owner text NOT NULL,
    PRIMARY KEY (op, fn)
);
CREATE TABLE cella.guard_text (
    hash bytea PRIMARY KEY,
    fn text NOT NULL,
    body text NOT NULL
);
CREATE TABLE cella.keyring (
    one boolean PRIMARY KEY DEFAULT true CHECK (one),
    fn regprocedure NOT NULL,
    owner text NOT NULL
);
CREATE TABLE cella.power (
    op text PRIMARY KEY,
    power text NOT NULL,
    amount text,
    owner text NOT NULL
);
CREATE SEQUENCE cella.receipt_seq;
REVOKE ALL ON cella.head, cella.signer, cella.log, cella.receipt, cella.guard, cella.guard_text, cella.keyring, cella.power, cella.receipt_seq FROM PUBLIC;
GRANT SELECT ON cella.head, cella.signer, cella.log, cella.guard, cella.guard_text, cella.keyring, cella.power TO PUBLIC;
GRANT SELECT (n, op, actor, device, nonce, request, signature, payload, at, hash, sig, key, entry, alg) ON cella.receipt TO PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.head', '');
SELECT pg_catalog.pg_extension_config_dump('cella.signer', '');
SELECT pg_catalog.pg_extension_config_dump('cella.log', '');
SELECT pg_catalog.pg_extension_config_dump('cella.receipt', '');
SELECT pg_catalog.pg_extension_config_dump('cella.guard', '');
SELECT pg_catalog.pg_extension_config_dump('cella.guard_text', '');
SELECT pg_catalog.pg_extension_config_dump('cella.keyring', '');
SELECT pg_catalog.pg_extension_config_dump('cella.power', '');
SELECT pg_catalog.pg_extension_config_dump('cella.receipt_seq', '');
",
    name = "notary_tables",
    bootstrap,
);

/// The transaction's verdict date: fixed at its first use, by `submit` or
/// by a write before it, and recorded in the log. Guards read this, never
/// `now()`.
#[pg_extern(stable)]
fn verdict_date() -> pgrx::datum::Date {
    notary::verdict_date()
}

/// The transaction's receipt number: one write, one receipt, taken at its
/// first use, by the handler or by `submit`, which signs it. Receipts order
/// stances; a write that rolls back leaves a gap here, never in the log.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn receipt() -> i64 {
    notary::receipt()
}

/// Checks the member's signature on the request, that the payload restates
/// the request wherever it carries the same field, that the device is the
/// actor's current key and that its nonce is new, then runs the op's guards,
/// signs the receipt, keeping the request's salt, and appends a numbered,
/// signed verdict naming it. Call it last in the handler's transaction.
/// `signed` is `{request, device, salt, nonce, sig}`, bytes in hex. A refusal raises SQLSTATE 09000 with its
/// reason, so the transaction rolls back and no number is used; the rows
/// returned are therefore always settled.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn submit(
    op: &str,
    payload: JsonB,
    actor: &str,
    signed: JsonB,
) -> TableIterator<
    'static,
    (
        name!(verdict, i64),
        name!(state, String),
        name!(reason, Option<String>),
    ),
> {
    let n = notary::submit(op, &payload, actor, &signed);
    TableIterator::once((n, "settled".to_string(), None))
}

/// Opens the item at `place` of the call this transaction began, first in
/// the item's own savepoint and before its state: every row the trigger
/// counts until the item is judged is that item's. Refused with SQLSTATE
/// 09000 where no write was begun, where `place` is not the next in the
/// call's order, where the savepoint already opened an item, or at the
/// call's own level.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn item(place: i32) {
    notary::open_item(place);
}

/// Judges the item its savepoint opened by `item`, last in that savepoint
/// and after its state: under the head's lock, its personal
/// values committed under the call's receipt, it runs the op's guards on
/// the item. A refusal raises SQLSTATE 09000 with the guard's reason, and
/// the handler rolls back to the item's savepoint; an item judged in a
/// savepoint rolled back is judged no longer.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn judge(payload: JsonB) {
    notary::judge_item(&payload);
}

/// Settles a call of several items as one entry, signed once. `items` are
/// the call's payloads in its order; `refused`, the items its handler
/// rolled back to their savepoints, each `{item, reason, fix}`, `item` its
/// place in the call; `signed.request` the call's requests, one per item,
/// which the member signed together. Every other item applied, and is one
/// `judge` accepted in this write, in the call's order. The entry's logged
/// payload holds the call under `$call`: each applied item as it is logged
/// and each refused one as `{"$refused": {reason, fix}}`. An atomic call
/// with any item refused, or a call where none applied, is refused whole
/// with SQLSTATE 09000, as a call of one is, and uses no number.
#[pg_extern(name = "submit", volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn submit_call(
    op: &str,
    items: JsonB,
    refused: JsonB,
    actor: &str,
    signed: JsonB,
    atomic: bool,
) -> TableIterator<
    'static,
    (
        name!(verdict, i64),
        name!(state, String),
        name!(reason, Option<String>),
    ),
> {
    let n = notary::submit_call(op, &items, &refused, actor, &signed, atomic);
    TableIterator::once((n, "settled".to_string(), None))
}

/// Opens a write, after `BEGIN` and before its state: the op, the member it
/// is for and the envelope `submit` takes, `{request, device, salt, nonce,
/// sig}`, whose signature and nonce it checks first. Until it
/// commits, the transaction may write the registered state tables and
/// reads as a write's where the keyring holds its device, as its reader
/// otherwise; it commits only with the verdict `submit` appends
/// for the same op, actor, device, nonce and signature, and a savepoint
/// rolled back past it undoes it. One per transaction.
#[pg_extern(volatile)]
fn begin(op: &str, actor: &str, signed: JsonB) {
    notary::begin(op, actor, &signed);
}

/// Opens a dry run's write, unsigned, as `begin` opens a write: its state
/// may be written, but it reads as its reader and no `submit` settles it.
#[pg_extern(volatile)]
fn rehearse(op: &str, actor: &str, device: &[u8]) {
    notary::rehearse(op, actor, device);
}

/// Opens the scope's own write, the one kind no person signs: refused,
/// naming the op, for an op `cella.scope_acts` does not list; otherwise
/// signs `request` as the scope with the key in office, its actor the
/// scope's address and its device the key's public half, begins the write
/// with that envelope as `begin` does and returns it, for `submit`.
#[pg_extern(volatile)]
fn begin_as_scope(op: &str, request: JsonB) -> JsonB {
    notary::begin_as_scope(op, &request)
}

/// Whether this transaction reads as a write's: one `begin` opened, its
/// signature checked and its device the keyring's, or where a superuser
/// set `cella.writing`. Read in the backend that began it alone, so never
/// in a parallel worker.
#[pg_extern(stable, parallel_restricted)]
fn writing() -> bool {
    notary::writing()
}

/// The notary's trigger on every registered state table, row by row and
/// on a truncate: refuses a change no begun transaction makes, unless the
/// notary is redacting or a superuser set `cella.unbound`; in an import,
/// keeps what it did to the row, for the batch to be bound to.
#[pg_trigger]
fn notarised<'a>(
    trigger: &'a PgTrigger<'a>,
) -> Result<Option<PgHeapTuple<'a, AllocatedByPostgres>>, PgTriggerError> {
    notary::notarised(&trigger.table_schema()?, &trigger.table_name()?, || {
        changed(trigger)
    });
    Ok(None)
}

/// What a statement did to the row its trigger fired on: the row before
/// and after it, each as its JSON, every column by its name.
fn changed(trigger: &PgTrigger<'_>) -> notary::Change {
    let data = trigger.trigger_data();
    let row = |tuple: pg_sys::HeapTuple| -> serde_json::Value {
        // SAFETY: an AFTER ROW trigger's tuples are valid while it runs,
        // and its relation's descriptor describes them.
        let json = unsafe {
            let datum = pg_sys::heap_copy_tuple_as_datum(tuple, (*data.tg_relation).rd_att);
            pgrx::direct_function_call::<String>(pg_sys::row_to_json, &[Some(datum)])
        };
        json.and_then(|j| serde_json::from_str(&j).ok())
            .unwrap_or(serde_json::Value::Null)
    };
    match trigger.op() {
        Ok(PgTriggerOperation::Insert) => notary::Change::Insert(row(data.tg_trigtuple)),
        Ok(PgTriggerOperation::Update) => {
            notary::Change::Update(row(data.tg_trigtuple), row(data.tg_newtuple))
        }
        Ok(PgTriggerOperation::Delete) => notary::Change::Delete(row(data.tg_trigtuple)),
        _ => notary::Change::Truncate,
    }
}

// The registered state tables: every table whose rows only a write may
// change, each with the notary's trigger, installed by `cella.notarise`,
// which a superuser runs; the org core runs it on every table a feat or a
// graft makes. A table is named, not referenced by oid, so a dump keeps it.

extension_sql!(
    r"
CREATE TABLE cella.state (
    schema text NOT NULL,
    tab text NOT NULL,
    PRIMARY KEY (schema, tab)
);
CREATE FUNCTION cella.notarise(tab regclass) RETURNS boolean LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  INSERT INTO cella.state (schema, tab)
  SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.oid = notarise.tab
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  -- A partition takes its row trigger from its table, registered before
  -- or after it.
  IF NOT (SELECT c.relispartition FROM pg_class c WHERE c.oid = notarise.tab) THEN
    EXECUTE format('CREATE CONSTRAINT TRIGGER notarised AFTER INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION cella.notarised()', notarise.tab);
  END IF;
  EXECUTE format('CREATE TRIGGER notarised_truncate BEFORE TRUNCATE ON %s FOR EACH STATEMENT EXECUTE FUNCTION cella.notarised()', notarise.tab);
  RETURN true;
END
$$;
REVOKE ALL ON cella.state FROM PUBLIC;
GRANT SELECT ON cella.state TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.notarise(regclass) FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.state', '');
",
    name = "state_tables",
    requires = ["notary_tables", notarised],
);

/// The id of the action `submit` is judging; NULL outside it.
#[pg_extern(stable)]
fn action() -> Option<String> {
    notary::action()
}

/// The member the write being judged is for; NULL outside `submit`.
#[pg_extern(stable)]
fn actor() -> Option<String> {
    notary::actor()
}

/// The public key of the device that signed the write being judged; NULL
/// outside `submit`, and for an effect, which no device signs.
#[pg_extern(stable)]
fn device() -> Option<Vec<u8>> {
    notary::device()
}

/// The entry the effect being judged follows; NULL outside `follow`.
#[pg_extern(stable)]
fn cause() -> Option<i64> {
    notary::cause()
}

/// Whether the write being judged is the scope's own, signed by its key in
/// office on an op `cella.scope_acts` lists; false outside `submit` and
/// while an effect is judged.
#[pg_extern(stable)]
fn by_scope() -> bool {
    notary::by_scope()
}

/// Appends an effect of the write this transaction began, after its
/// `submit`: an entry with no signature of its own, on the authority of
/// entry `cause`, which this transaction appended, settled, fewer than five
/// effects from its decision, and whose op `cella.follows` lets `op`
/// follow. Runs the op's guards as `submit` does, with the decision's
/// actor and no device, and appends an entry naming its cause by number
/// and hash. A refusal raises SQLSTATE 09000 with its reason: the handler
/// rolls back to the effect's savepoint and calls `forgo`.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn follow(
    op: &str,
    payload: JsonB,
    cause: i64,
) -> TableIterator<
    'static,
    (
        name!(verdict, i64),
        name!(state, String),
        name!(reason, Option<String>),
    ),
> {
    let n = notary::follow(op, &payload, cause);
    TableIterator::once((n, "settled".to_string(), None))
}

/// Records an effect forgone, after its savepoint rolled back: refused by
/// its guards, or forgone with an effect it requires. An entry citing
/// `cause`, which this transaction appended, settled or forgone, recorded
/// forgone with `why`, which the log keeps: it names no person.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn forgo(
    op: &str,
    cause: i64,
    why: &str,
) -> TableIterator<
    'static,
    (
        name!(verdict, i64),
        name!(state, String),
        name!(reason, Option<String>),
    ),
> {
    let n = notary::forgo(op, cause, why);
    TableIterator::once((n, "forgone".to_string(), Some(why.to_string())))
}

/// Opens an import, after `BEGIN` and before its state: `cella.open_import`
/// opens the batch import key `key`'s mandate covers, from `source` into
/// `slices`, and retires the key; until it commits, the transaction may
/// write the registered state tables of those slices alone, and it commits
/// only with the batch `submit_import` appends. Returns the import's id.
#[pg_extern(volatile)]
fn begin_import(key: &[u8], source: &str, slices: Vec<String>) -> i64 {
    notary::begin_import(key, source, &slices)
}

/// Appends the batch the transaction's import opened, in one go, each
/// entry `{op, payload, signed}` signed by the import key, carrying its
/// provenance, checked for its shape and judged by no guard; a refusal of
/// any entry raises SQLSTATE 09000, so none is appended. One row per
/// entry, in the batch's order.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn submit_import(
    batch: JsonB,
) -> TableIterator<
    'static,
    (
        name!(verdict, i64),
        name!(state, String),
        name!(reason, Option<String>),
    ),
> {
    TableIterator::new(
        notary::submit_import(&batch)
            .into_iter()
            .map(|n| (n, "settled".to_string(), None)),
    )
}

// Which op may follow which as its effect: each row registered by the
// feat or graft that carries or reacts, from its migration, `required`
// saying the cause stands only with the effect, from entry `since` on, the
// first after the row was registered or its requirement changed.

extension_sql!(
    r"
CREATE TABLE cella.follows (
    cause text NOT NULL,
    op text NOT NULL,
    owner text NOT NULL,
    required boolean NOT NULL DEFAULT false,
    since bigint NOT NULL CHECK (since > 0),
    PRIMARY KEY (cause, op)
);
CREATE FUNCTION cella.lets_follow(cause text, op text, owner text, required boolean DEFAULT false) RETURNS void
LANGUAGE sql SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  INSERT INTO cella.follows (cause, op, owner, required, since)
  VALUES (lets_follow.cause, lets_follow.op, lets_follow.owner, lets_follow.required, coalesce((SELECT h.n FROM cella.head h), 0) + 1)
  ON CONFLICT ON CONSTRAINT follows_pkey DO UPDATE SET owner = excluded.owner, required = excluded.required,
    since = CASE WHEN follows.required = excluded.required THEN follows.since ELSE excluded.since END;
END;
REVOKE ALL ON cella.follows FROM PUBLIC;
GRANT SELECT ON cella.follows TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.lets_follow(text, text, text, boolean) FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.follows', '');
",
    name = "follows",
    requires = ["notary_tables"],
);

// The version of each domain event an op makes, registered by the slice
// that folds the op into its state, from its migration: the notary stamps
// each entry of the op with them, as `$v` in its logged payload, so the
// log keeps the version every event was written at. Its owner is the op's
// feat. Registering again sets the version, for the entries after it.
extension_sql!(
    r"
CREATE TABLE cella.event_version (
    op text NOT NULL,
    event text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    owner text NOT NULL,
    PRIMARY KEY (op, event)
);
CREATE FUNCTION cella.lets_version(op text, event text, version integer) RETURNS void
LANGUAGE sql SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  INSERT INTO cella.event_version (op, event, version, owner)
  VALUES (lets_version.op, lets_version.event, lets_version.version, split_part(lets_version.op, ':', 1))
  ON CONFLICT ON CONSTRAINT event_version_pkey DO UPDATE SET version = excluded.version, owner = excluded.owner;
END;
REVOKE ALL ON cella.event_version FROM PUBLIC;
GRANT SELECT ON cella.event_version TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.lets_version(text, text, integer) FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.event_version', '');
",
    name = "event_version",
    requires = ["notary_tables"],
);

// The span: the one function naming the slices an entry may write, `(op
// text, n bigint) RETURNS text[]`, the schemas entry `n` of `op` spans.
// At commit the notary refuses a row a begun write changed in a state
// table outside every slice its entries span. The extension knows no
// slice, so the org core registers it, as one feat registers the keyring.
extension_sql!(
    r"
CREATE TABLE cella.span (
    one boolean PRIMARY KEY DEFAULT true CHECK (one),
    fn regprocedure NOT NULL,
    owner text NOT NULL
);
REVOKE ALL ON cella.span FROM PUBLIC;
GRANT SELECT ON cella.span TO PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.span', '');
",
    name = "span",
    requires = ["notary_tables"],
);

// The ops whose write enrols the device that signs it, as an invitation's
// take-up does, registered by the op's slice from its migration: begun with
// a device the keyring does not hold yet, such a write opens, reading as
// its reader to its end, and `submit` asks the keyring after its state;
// any other op's is refused at begin. Its owner is the op's feat.
extension_sql!(
    r"
CREATE TABLE cella.enrols (
    op text PRIMARY KEY,
    owner text NOT NULL
);
CREATE FUNCTION cella.lets_enrol(op text) RETURNS void
LANGUAGE sql SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  INSERT INTO cella.enrols (op, owner) VALUES (lets_enrol.op, split_part(lets_enrol.op, ':', 1))
  ON CONFLICT ON CONSTRAINT enrols_pkey DO NOTHING;
END;
REVOKE ALL ON cella.enrols FROM PUBLIC;
GRANT SELECT ON cella.enrols TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.lets_enrol(text) FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.enrols', '');
",
    name = "enrols",
    requires = ["notary_tables"],
);

// The ops the scope signs itself, with its key in office, registered by
// the op's slice from its migration, as the motion feat registers a
// motion's close at its deadline: `begin` and `submit` accept the scope's
// key on such an op alone, and refuse it on any other, naming it. Its
// owner is the op's feat.
extension_sql!(
    r"
CREATE TABLE cella.scope_acts (
    op text PRIMARY KEY,
    owner text NOT NULL
);
CREATE FUNCTION cella.lets_scope_act(op text) RETURNS void
LANGUAGE sql SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  INSERT INTO cella.scope_acts (op, owner) VALUES (lets_scope_act.op, split_part(lets_scope_act.op, ':', 1))
  ON CONFLICT ON CONSTRAINT scope_acts_pkey DO NOTHING;
END;
REVOKE ALL ON cella.scope_acts FROM PUBLIC;
GRANT SELECT ON cella.scope_acts TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.lets_scope_act(text) FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.scope_acts', '');
",
    name = "scope_acts",
    requires = ["notary_tables"],
);

// The signed heads. Every `cella.head_every` entries the notary signs the
// chain's head, the hash of the entry it has reached, in each algorithm it
// holds a key in, a row per signature, named by its algorithm and its
// signer; beside the log and outside every entry's hash, so a head added
// later, or in an algorithm added later, changes no entry. A signer's
// keys beside its own Ed25519 one, its ML-DSA-65 key among them, are kept
// once, the first time each signs a head.
extension_sql!(
    r"
CREATE TABLE cella.signer_key (
    signer integer NOT NULL REFERENCES cella.signer,
    alg text NOT NULL CHECK (alg ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    public bytea NOT NULL,
    PRIMARY KEY (signer, alg)
);
CREATE TABLE cella.signed_head (
    n bigint NOT NULL REFERENCES cella.log,
    alg text NOT NULL CHECK (alg ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    key integer NOT NULL REFERENCES cella.signer,
    sig bytea NOT NULL,
    PRIMARY KEY (n, alg)
);
REVOKE ALL ON cella.signer_key, cella.signed_head FROM PUBLIC;
GRANT SELECT ON cella.signer_key, cella.signed_head TO PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.signer_key', '');
SELECT pg_catalog.pg_extension_config_dump('cella.signed_head', '');
",
    name = "signed_heads",
    requires = ["notary_tables"],
);

// The ids of the records an entry is about, as text, by the rule
// org core's `cella.named` names them by: every plain text or number of its form,
// or of each item of a call of several (`$call`),
// under its op's thing or a slice its op names. A function of the entry
// alone, so the log keeps an index of them, which finds the entries about
// a record without reading the log, as org core's `cella.made` reads them.
extension_sql!(
    r"
CREATE FUNCTION cella.about(op text, form jsonb) RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE
RETURN ARRAY(
  SELECT c.item ->> u.k
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(form -> '$call') = 'array' THEN form -> '$call' ELSE '[]'::jsonb || form END)
    WITH ORDINALITY AS c(item, at)
  CROSS JOIN unnest(array_prepend(split_part(op, ':', 2), string_to_array(split_part(op, ':', 1), '-')))
    WITH ORDINALITY AS u(k, place)
  WHERE jsonb_typeof(c.item -> u.k) IN ('string', 'number')
  ORDER BY c.at, u.place
);
CREATE INDEX log_about ON cella.log USING gin (cella.about(op, form));
",
    name = "log_about",
    requires = ["notary_tables"],
);

/// Recomputes the chain from the first entry and checks every signature
/// against the key in office at its entry, as `cella.signer` keeps it, and
/// that the head names the last entry. The key file is not read: a log
/// verifies after its key is rotated or lost.
#[pg_extern(stable, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn verify_log() -> bool {
    notary::verify_log()
}

/// Checks the log after entry `after` as `verify_log` checks it whole,
/// from that entry's hash as it stands: where a checkpoint the fold
/// recorded is trusted, a verification starts there, never from the first
/// entry. `after` is the end of a write.
#[pg_extern(stable, security_definer, name = "verify_log")]
#[search_path(pg_catalog, pg_temp)]
fn verify_log_after(after: i64) -> bool {
    notary::verify_after(after)
}

/// Whether `request` is what receipt `n`'s member signed: salted with the
/// salt the receipt keeps, its digest is the one their signature names.
/// NULL for no such receipt, or one taken before 0.3.0, which kept no
/// salt. The owner's, since it would confirm a guess of a request.
#[pg_extern(stable, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn signed(n: i64, request: JsonB) -> Option<bool> {
    notary::was_signed(n, &request.0)
}

extension_sql!(
    r"
REVOKE EXECUTE ON FUNCTION cella.signed(bigint, jsonb) FROM PUBLIC;
",
    name = "signed_owner",
    requires = [signed],
);

/// The public key of `cella.key_file`, which signs the next entry.
#[pg_extern(stable, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn notary_key() -> Vec<u8> {
    notary::public_key().to_vec()
}

// Personal data: the retention classes and their clocks, which columns
// hold personal data and of whom, each feat registering its own; and the
// vault, which only these functions write: each subject's keys per class
// and year, sealed under the wrap key derived from the vault's own key
// file, never the notary's, the salts
// and sealed values that open the log's commitments, the erasures asked
// and the sweeps carried out. No role but the extension's owner reads the
// keys or the secrets.

extension_sql!(
    r#"
CREATE TABLE cella.retention (
    class text PRIMARY KEY CHECK (class ~ '^[a-z][a-z-]*$'),
    years integer NOT NULL CHECK (years >= 0),
    restricted boolean NOT NULL,
    basis text NOT NULL
);
INSERT INTO cella.retention (class, years, restricted, basis) VALUES
  ('profile', 0, false, 'none: erased when asked (GDPR art. 17)'),
  ('contact', 0, false, 'none: erased when asked (GDPR art. 17)'),
  ('payroll', 5, true, 'Code du travail, art. L3243-4: the employer keeps a copy of each payslip for five years'),
  ('expense-receipt', 10, true, 'Code de commerce, art. L123-22: supporting vouchers are kept for ten years'),
  ('books', 10, true, 'Code de commerce, art. L123-22: accounting documents are kept for ten years');
CREATE TABLE cella.personal (
    schema text NOT NULL,
    tab text NOT NULL,
    col text NOT NULL,
    class text NOT NULL REFERENCES cella.retention,
    subject text NOT NULL,
    owner text NOT NULL,
    PRIMARY KEY (schema, tab, col)
);

-- A registered column exists, names its subject by another, and can be
-- redacted: text or JSON, which take the marker, or nullable.
CREATE FUNCTION cella.personal_checked() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  rel regclass := to_regclass(format('%I.%I', NEW.schema, NEW.tab));
  t regtype;
  required boolean;
BEGIN
  IF rel IS NULL THEN
    RAISE EXCEPTION 'cella.personal: no table %.%', NEW.schema, NEW.tab;
  END IF;
  SELECT a.atttypid::regtype, a.attnotnull INTO t, required
  FROM pg_attribute a WHERE a.attrelid = rel AND a.attname = NEW.col AND NOT a.attisdropped;
  IF t IS NULL THEN
    RAISE EXCEPTION 'cella.personal: no column %.%.%', NEW.schema, NEW.tab, NEW.col;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid = rel AND a.attname = NEW.subject AND NOT a.attisdropped) THEN
    RAISE EXCEPTION 'cella.personal: %.% has no column % naming the subject', NEW.schema, NEW.tab, NEW.subject;
  END IF;
  IF required AND t NOT IN ('text'::regtype, 'character varying'::regtype, 'jsonb'::regtype, 'json'::regtype) THEN
    RAISE EXCEPTION 'cella.personal: %.%.% is % and NOT NULL, so erasure cannot redact it', NEW.schema, NEW.tab, NEW.col, t;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER checked BEFORE INSERT OR UPDATE ON cella.personal
  FOR EACH ROW EXECUTE FUNCTION cella.personal_checked();

-- Redacts a subject's columns of a class in the read models: text takes
-- the marker `redacted`, JSON the string, anything else NULL.
CREATE FUNCTION cella.redact(subject text, class text) RETURNS integer LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  p record;
  t regtype;
  done integer := 0;
  n integer;
BEGIN
  FOR p IN SELECT x.schema, x.tab, x.col, x.subject AS who FROM cella.personal x WHERE x.class = redact.class ORDER BY 1, 2, 3 LOOP
    SELECT a.atttypid::regtype INTO t FROM pg_attribute a
    WHERE a.attrelid = format('%I.%I', p.schema, p.tab)::regclass AND a.attname = p.col;
    EXECUTE format('UPDATE %I.%I SET %I = %s WHERE %I = $1 AND %I IS NOT NULL', p.schema, p.tab, p.col,
      CASE WHEN t IN ('text'::regtype, 'character varying'::regtype) THEN '''redacted'''
           WHEN t IN ('jsonb'::regtype, 'json'::regtype) THEN '''"redacted"'''
           ELSE 'NULL' END,
      p.who, p.col) USING redact.subject;
    GET DIAGNOSTICS n = ROW_COUNT;
    done := done + n;
  END LOOP;
  RETURN done;
END
$$;

CREATE SCHEMA vault;
CREATE TABLE vault.key (
    subject text NOT NULL,
    class text NOT NULL REFERENCES cella.retention,
    year integer NOT NULL,
    sealed bytea NOT NULL,
    restricted date,
    wrap bytea NOT NULL CHECK (length(wrap) = 32),
    PRIMARY KEY (subject, class, year)
);
CREATE TABLE vault.secret (
    commitment bytea PRIMARY KEY CHECK (length(commitment) = 32),
    receipt bigint NOT NULL,
    subject text NOT NULL,
    class text NOT NULL,
    year integer NOT NULL,
    field text NOT NULL,
    salt bytea NOT NULL CHECK (length(salt) = 32),
    sealed bytea NOT NULL,
    FOREIGN KEY (subject, class, year) REFERENCES vault.key ON DELETE CASCADE
);
CREATE TABLE vault.erased (
    subject text NOT NULL,
    class text NOT NULL REFERENCES cella.retention,
    receipt bigint,
    date date NOT NULL,
    restricted boolean NOT NULL,
    PRIMARY KEY (subject, class)
);
CREATE TABLE vault.swept (
    subject text NOT NULL,
    class text NOT NULL,
    year integer NOT NULL,
    date date NOT NULL,
    PRIMARY KEY (subject, class, year)
);
REVOKE ALL ON cella.retention, cella.personal FROM PUBLIC;
GRANT SELECT ON cella.retention, cella.personal TO PUBLIC;
REVOKE ALL ON SCHEMA vault FROM PUBLIC;
REVOKE ALL ON vault.key, vault.secret, vault.erased, vault.swept FROM PUBLIC;
GRANT USAGE ON SCHEMA vault TO PUBLIC;
GRANT SELECT ON vault.erased TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.redact(text, text), cella.personal_checked() FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.personal', '');
SELECT pg_catalog.pg_extension_config_dump('vault.key', '');
SELECT pg_catalog.pg_extension_config_dump('vault.secret', '');
SELECT pg_catalog.pg_extension_config_dump('vault.erased', '');
SELECT pg_catalog.pg_extension_config_dump('vault.swept', '');
"#,
    name = "vault_tables",
    requires = ["notary_tables"],
);

/// Whether the notary is redacting personal data right now, the one
/// change a record that never changes takes: a feat's trigger that keeps a
/// row fixed lets it through, and a fold replaying a redaction under
/// `cella.fold_redacting`, which only a superuser sets.
#[pg_extern(stable)]
fn redacting() -> bool {
    vault::redacting()
}

/// An entry's payload as the log keeps it, each commitment opened: the
/// value the vault still holds, `restricted` for a class kept only by law,
/// `redacted` once erased. NULL for no such entry. The app may call it for
/// a read it has authorised.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn opened(n: i64) -> Option<JsonB> {
    vault::opened(n).map(JsonB)
}

/// Carries out what restricted erasures wait on once their legal clock
/// runs out on the verdict date: keys past their clock destroyed, and each
/// erasure whose clock has run out completed, its columns redacted. One row
/// per subject and class touched. A superuser's, run by `cella vault sweep`.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn vault_sweep() -> TableIterator<
    'static,
    (
        name!(subject, String),
        name!(class, String),
        name!(keys, i64),
        name!(redacted, bool),
    ),
> {
    TableIterator::new(vault::sweep(&notary::iso(notary::verdict_date())))
}

/// Seals every vault key under the wrap key of `cella.vault_key_file`:
/// each one naming the wrap key of `cella.vault_key_previous` is opened with
/// it, sealed again and names the current one. Returns how many moved; then
/// the previous file moves to `cella.vault_keys_kept`. A superuser's, run by
/// `cella vault rewrap`.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn vault_rewrap() -> i64 {
    vault::rewrap()
}

extension_sql!(
    r"
REVOKE EXECUTE ON FUNCTION cella.vault_rewrap() FROM PUBLIC;
",
    name = "vault_rewrap_owner",
    requires = [vault_rewrap],
);

/// Carries out again each erasure of a list, as `cella backup` writes it,
/// that the vault holds no tombstone for, or holds still restricted where
/// the list's was carried out in full: as the erasure did, under its date,
/// its tombstone naming no entry. Returns how many it carried out; run
/// again, none. A superuser's, run by `cella restore` before the database
/// opens to the app.
#[pg_extern(volatile, security_definer)]
#[search_path(pg_catalog, pg_temp)]
fn vault_reerase(erasures: JsonB) -> i64 {
    vault::reerase(&erasures.0)
}

extension_sql!(
    r"
REVOKE EXECUTE ON FUNCTION cella.vault_reerase(jsonb) FROM PUBLIC;
",
    name = "vault_reerase_owner",
    requires = [vault_reerase],
);

/// Names in each vault key a version before 0.9.0 sealed the wrap key
/// that opens it, the current one or the previous one, and fails naming a
/// key that opens under neither. Its symbol only: the upgrade script to
/// 0.9.0 declares it, calls it once and drops it, so no install keeps it.
#[pg_extern(volatile, sql = false)]
fn vault_name_wraps() -> i64 {
    vault::name_wraps()
}
