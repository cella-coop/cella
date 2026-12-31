//! The plumbing behind `submit` and `verify_log`: the head lock, the
//! registries, the key file, the receipts and the log rows, reached through
//! SPI. Hashing, signing and every signature check are `cella_guards`'s;
//! whether a device is current is the keyring's, and whether a write may
//! pass is its guards', both in SQL.

use crate::vault;
use crate::{CLOCK, HEAD_EVERY, KEY_FILE, SCOPE, TIMEZONE, UNBOUND, WRITING};
use cella_guards::hex::{hex, unhex};
use cella_guards::import;
use cella_guards::log::{
    self, Basis, Chain, DEEPEST, Entry, Follows, Guard, Key, Receipt, Signer, SignerKey,
    Unfollowed, Written,
};
use cella_guards::sign::{self, Alg, Request};
use pgrx::prelude::*;
use pgrx::spi::SpiClient;
use pgrx::{
    JsonB, PgMemoryContexts, PgSubXactCallbackEvent, PgXactCallbackEvent,
    register_subxact_callback, register_xact_callback,
};
use serde_json::{Value, json};
use std::cell::{Cell, RefCell};

thread_local! {
    static DATE: RefCell<Option<(i32, u8, u8)>> = const { RefCell::new(None) };
    static KEY: RefCell<Option<(String, Key)>> = const { RefCell::new(None) };
    static RECEIPT: RefCell<Option<(i64, String)>> = const { RefCell::new(None) };
    static WRITE: RefCell<Option<Context>> = const { RefCell::new(None) };
    static WRITTEN: RefCell<Vec<(Written, pg_sys::SubTransactionId)>> = const { RefCell::new(Vec::new()) };
    static FOLLOWS: RefCell<Vec<Follows>> = const { RefCell::new(Vec::new()) };
    static JUDGED: RefCell<Vec<(Judged, pg_sys::SubTransactionId)>> = const { RefCell::new(Vec::new()) };
    static CHANGED: RefCell<Vec<Changed>> = const { RefCell::new(Vec::new()) };
    static ITEMS: RefCell<Vec<Opened>> = const { RefCell::new(Vec::new()) };
    static NEXT: Cell<usize> = const { Cell::new(0) };
    static VERDICT: Cell<Option<pg_sys::SubTransactionId>> = const { Cell::new(None) };
    static EFFECTS: RefCell<Vec<pg_sys::SubTransactionId>> = const { RefCell::new(Vec::new()) };
    static IMPORTED: RefCell<Vec<(String, Change, pg_sys::SubTransactionId)>> = const { RefCell::new(Vec::new()) };
}

/// The key a call of several items keeps them under in its entry's
/// logged payload, each applied item's as it is logged and each refused
/// one as its reason and fix.
pub(crate) const CALL: &str = "$call";

/// The key of an entry's logged payload holding the version of each domain
/// event its op makes, `{event: version}`, as `cella.event_version` holds
/// them when it is appended.
pub(crate) const VERSIONS: &str = "$v";

/// An item of the call begun that its guards accepted: its payload and
/// its logged form.
#[derive(Clone)]
struct Judged {
    place: usize,
    payload: Value,
    form: Value,
}

/// An item of the call begun that `cella.item` opened: its place in the
/// call, the savepoint that opened it, which a released savepoint hands
/// to its parent and a rolled-back one takes with it, and whether `judge`
/// accepted it.
struct Opened {
    place: usize,
    sub: pg_sys::SubTransactionId,
    judged: bool,
}

/// Rows a begun write changed in one table, counted against the item open
/// when they changed, none where none was, and the subtransaction they
/// were changed in, which a released savepoint hands to its parent and a
/// rolled-back one takes with it; and whether their item's judgment
/// claims them. The table is named with its schema, the slice whose rows
/// they are, which the span judges at commit.
struct Changed {
    schema: String,
    table: String,
    sub: pg_sys::SubTransactionId,
    item: Option<usize>,
    claimed: bool,
    rows: u64,
}

pub(crate) fn fail(msg: impl Into<String>) -> ! {
    ereport!(ERROR, PgSqlErrorCode::ERRCODE_INTERNAL_ERROR, msg.into());
}

/// A refusal: SQLSTATE 09000, which the handler maps to `Refused`.
pub(crate) fn refuse(reason: impl Into<String>, detail: impl Into<String>) -> ! {
    ereport!(
        ERROR,
        PgSqlErrorCode::ERRCODE_TRIGGERED_ACTION_EXCEPTION,
        reason.into(),
        detail.into()
    );
}

pub(crate) fn spi<T>(r: Result<T, pgrx::spi::Error>) -> T {
    r.unwrap_or_else(|e| fail(format!("cella: {e}")))
}

/// The first column of the first row, or `None` when there is no row: a
/// guard whose query finds nothing accepts.
pub(crate) fn first<T: pgrx::datum::FromDatum + pgrx::datum::IntoDatum>(
    rows: pgrx::spi::SpiTupleTable<'_>,
) -> Option<T> {
    if rows.is_empty() {
        return None;
    }
    spi(rows.first().get_one::<T>())
}

pub(crate) fn setting(guc: &pgrx::guc::GucSetting<Option<std::ffi::CString>>) -> Option<String> {
    guc.get()
        .and_then(|c| c.to_str().ok().map(str::to_string))
        .filter(|c| !c.is_empty())
}

pub fn verdict_date() -> pgrx::datum::Date {
    let (y, m, d) = DATE.with(|cell| {
        if let Some(date) = *cell.borrow() {
            return date;
        }
        let date: Option<pgrx::datum::Date> = spi(match setting(&CLOCK) {
            Some(c) => Spi::get_one_with_args("SELECT $1::date", &[c.into()]),
            None => Spi::get_one_with_args(
                "SELECT (clock_timestamp() AT TIME ZONE $1)::date",
                &[setting(&TIMEZONE).unwrap_or_else(|| "UTC".into()).into()],
            ),
        });
        let date = date.unwrap_or_else(|| fail("cella: no verdict date"));
        let fixed = (date.year(), date.month(), date.day());
        *cell.borrow_mut() = Some(fixed);
        register_xact_callback(PgXactCallbackEvent::Commit, forget_date);
        register_xact_callback(PgXactCallbackEvent::Abort, forget_date);
        fixed
    });
    pgrx::datum::Date::new(y, m, d).unwrap_or_else(|e| fail(format!("cella: {e}")))
}

fn forget_date() {
    DATE.with(|c| c.borrow_mut().take());
}

pub(crate) fn iso(d: pgrx::datum::Date) -> String {
    format!("{:04}-{:02}-{:02}", d.year(), d.month(), d.day())
}

fn scope() -> String {
    setting(&SCOPE).unwrap_or_else(|| {
        fail("cella.scope is not set: the scope's address, which every signature names")
    })
}

/// The scope's signing key, from the two seeds of its key file. The vault's
/// wrap key comes from a file of its own (`vault::wrap`).
fn with_key<T>(f: impl FnOnce(&Key) -> T) -> T {
    let path = setting(&KEY_FILE).unwrap_or_else(|| fail("cella.key_file is not set"));
    KEY.with(|cell| {
        let stale = cell.borrow().as_ref().is_none_or(|(p, _)| *p != path);
        if stale {
            let seed = std::fs::read(&path)
                .unwrap_or_else(|e| fail(format!("cella.key_file {path}: {e}")));
            let key =
                Key::read(&seed).unwrap_or_else(|e| fail(format!("cella.key_file {path}: {e}")));
            *cell.borrow_mut() = Some((path, key));
        }
        let held = cell.borrow();
        let (_, key) = held.as_ref().expect("key loaded");
        f(key)
    })
}

pub fn public_key() -> [u8; 32] {
    with_key(Key::public)
}

/// The transaction's receipt: one write, one receipt, taken at its first
/// use and signed by `submit`. A write that rolls back leaves a gap in the
/// numbers, never in the log.
fn taken() -> (i64, String) {
    RECEIPT.with(|cell| {
        let held = cell.borrow().clone();
        if let Some(r) = held {
            return r;
        }
        let (n, at) = spi(Spi::get_two::<i64, String>(
            "SELECT nextval('cella.receipt_seq'),
                    to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')",
        ));
        let r = (n.unwrap_or_else(|| fail("cella: no receipt")), at.unwrap_or_else(|| fail("cella: no receipt time")));
        *cell.borrow_mut() = Some(r.clone());
        register_xact_callback(PgXactCallbackEvent::Commit, forget_receipt);
        register_xact_callback(PgXactCallbackEvent::Abort, forget_receipt);
        r
    })
}

fn forget_receipt() {
    RECEIPT.with(|c| c.borrow_mut().take());
}

pub fn receipt() -> i64 {
    taken().0
}

/// Locks the head row, made by the first write, and reads it: the last
/// entry's number and hash. Every write, and every rewrap of the vault,
/// holds it until it commits.
pub(crate) fn lock_head(c: &mut SpiClient<'_>) -> (i64, [u8; 32]) {
    spi(c.update(
        "INSERT INTO cella.head VALUES (true, 0, $1) ON CONFLICT DO NOTHING",
        None,
        &[log::GENESIS.to_vec().into()],
    ));
    let head = spi(c.update("SELECT n, hash FROM cella.head FOR UPDATE", Some(1), &[]));
    let (n, hash) = spi(head.first().get_two::<i64, Vec<u8>>());
    let hash = hash
        .and_then(|h| h.try_into().ok())
        .unwrap_or_else(|| fail("cella: the head's hash is not 32 bytes"));
    (n.unwrap_or_else(|| fail("cella: no head")), hash)
}

/// The id of the key file's key, which signs entry `n`: registered in
/// `cella.signer` as in office from `n` the first time it signs. A key a
/// later one replaced never signs again.
fn signer(c: &mut SpiClient<'_>, n: i64) -> i32 {
    let public = public_key().to_vec();
    let known = spi(c.select(
        "SELECT id, id = (SELECT max(id) FROM cella.signer) FROM cella.signer WHERE public = $1",
        Some(1),
        &[public.clone().into()],
    ));
    if !known.is_empty() {
        let (id, current) = spi(known.first().get_two::<i32, bool>());
        let id = id.unwrap_or_else(|| fail("cella: a signer has no id"));
        if current != Some(true) {
            fail(format!(
                "cella.key_file holds signer {id}'s key, which a later key replaced: a retired key never signs again"
            ));
        }
        return id;
    }
    let added = spi(c.update(
        "INSERT INTO cella.signer (id, public, algorithm, since) SELECT coalesce(max(id), 0) + 1, $1, 'ed25519', $2 FROM cella.signer RETURNING id",
        Some(1),
        &[public.into(), n.into()],
    ));
    first::<i32>(added).unwrap_or_else(|| fail("cella: the key file's key was not registered"))
}

/// The action `submit` or `follow` is judging, for the guards to read
/// through `cella.action()`, `cella.actor()`, `cella.device()` and
/// `cella.cause()`: an effect has no device, its actor is its decision's,
/// and it names the entry it follows.
#[derive(Clone)]
struct Context {
    op: String,
    actor: String,
    device: Option<Vec<u8>>,
    cause: Option<i64>,
}

/// Holds the context while a write is judged, and clears it on return and
/// on unwind.
struct During;

impl During {
    fn enter(ctx: Context) -> Self {
        WRITE.with(|c| *c.borrow_mut() = Some(ctx));
        Self
    }
}

impl Drop for During {
    fn drop(&mut self) {
        WRITE.with(|c| c.borrow_mut().take());
    }
}

/// The write a transaction opened with `cella.begin`, the subtransaction
/// that opened it, and the one its verdict was appended in, if any: a
/// savepoint rolled back past either undoes it, as it undoes the state.
/// `signed` is the nonce and signature `begin` checked, and none for a
/// dry run `cella.rehearse` opened, which no `submit` settles; `whole`,
/// whether it reads as a write's, which a dry run never does, nor a write
/// whose device the keyring did not hold as it began;
/// and `import`, the batch it opened, where `cella.begin_import` opened it.
struct Begun {
    write: Context,
    sub: pg_sys::SubTransactionId,
    settled: Option<pg_sys::SubTransactionId>,
    signed: Option<(String, Vec<u8>)>,
    whole: bool,
    import: Option<Import>,
}

/// The batch an import opened: its id in `cella.import`, its source and
/// the slices, by their schemas, that it writes.
#[derive(Clone)]
struct Import {
    id: i64,
    source: String,
    slices: Vec<String>,
}

/// What an import opens as its write: no action of its own, its actor the
/// grantee the import key acts for, its device the key.
const IMPORTING: &str = "import";

fn importing() -> Option<(Context, Import, bool)> {
    BEGUN.with(|b| {
        b.borrow().as_ref().and_then(|b| {
            b.import
                .clone()
                .map(|i| (b.write.clone(), i, b.settled.is_some()))
        })
    })
}

thread_local! {
    static BEGUN: RefCell<Option<Begun>> = const { RefCell::new(None) };
}

fn begun() -> Option<Context> {
    BEGUN.with(|b| b.borrow().as_ref().map(|b| b.write.clone()))
}

/// Whether this transaction reads as a write's: one `begin` opened, its
/// signature checked and its device a current key of the actor, and not
/// yet ended nor rolled back past its begin; or a superuser set
/// `cella.writing`, as a slice test does below the notary. Never a setting
/// the app's role can set, so no row-level policy opens to a transaction
/// no member signed a write for.
pub fn writing() -> bool {
    BEGUN.with(|b| b.borrow().as_ref().is_some_and(|b| b.whole)) || WRITING.get()
}

fn subtransaction() -> pg_sys::SubTransactionId {
    // SAFETY: reads the backend's current subtransaction id.
    unsafe { pg_sys::GetCurrentSubTransactionId() }
}

/// Opens a write: after `BEGIN`, before its state, once its envelope
/// checks: the member's signature over the scope, the op, the actor, the
/// device, the salted request's digest and the nonce, the nonce never
/// counted and the device a current key of the actor, as `submit` checks
/// them, here without the head's lock, which `submit` takes to check them
/// again. Until it commits, the transaction may write the registered state
/// tables and reads as a write's, and it commits only with the verdict
/// `submit` appends for the same op, actor, device, nonce and signature.
/// On an empty log it asks no keyring, since the founding enrols its
/// signer's device in its own state and nothing is yet written to read;
/// and an op `cella.enrols` lists, whose write enrols the device that
/// signs it, as an invitation's take-up, begins with a device the keyring
/// does not hold yet and reads as its reader to its end, `submit` asking
/// the keyring after its state.
pub fn begin(op: &str, actor: &str, envelope: &JsonB) {
    let at_begin = || format!("{op} refused at begin, before its state");
    let Some(s) = signed(&envelope.0) else {
        refuse(
            format!(
                "{op} is not signed: a write begins with its request, device, salt, nonce and sig in hex"
            ),
            at_begin(),
        );
    };
    open(op, actor, &s.device, || {
        checked(op, actor, &s, at_begin);
        let whole = Spi::connect(|c| {
            let after = |by: &str| format!("{op} refused by {by} at begin, before its state");
            spent(c, &s, &after);
            let rows = spi(c.select("SELECT n FROM cella.head WHERE n > 0", Some(1), &[]));
            if first::<i64>(rows).is_none() {
                return true;
            }
            let Some(why) = unkeyed(c, guards_role(c), op, actor, &s) else {
                return true;
            };
            let rows = spi(c.select(
                "SELECT op FROM cella.enrols WHERE op = $1",
                Some(1),
                &[op.into()],
            ));
            if first::<String>(rows).is_none() {
                refuse(why, after(keyed_by(actor)));
            }
            false
        });
        (Some((s.nonce.clone(), s.sig.clone())), whole)
    });
}

/// Opens a dry run's write, unsigned: its state may be written and its
/// items opened and judged, as a write's are, but it reads as its reader,
/// since no member signed it, and `submit` refuses it, so it commits
/// nothing.
pub fn rehearse(op: &str, actor: &str, device: &[u8]) {
    if !Alg::Ed25519.fits(device) && !Alg::P256.fits(device) {
        refuse(
            format!(
                "{op} names no device: a device is a public key, 32 bytes of Ed25519 or a P-256 point compressed in 33"
            ),
            format!("{op} refused at begin, before its state"),
        );
    }
    open(op, actor, device, || (None, false));
}

/// Opens the write `begin` or `rehearse` asked for, once per transaction,
/// `signed`, which gives the nonce and signature it checked and whether
/// the write reads as a write's, run only once none is open.
fn open(
    op: &str,
    actor: &str,
    device: &[u8],
    signed: impl FnOnce() -> (Option<(String, Vec<u8>)>, bool),
) {
    let at_begin = || format!("{op} refused at begin, before its state");
    if let Some(open) = begun() {
        refuse(
            format!(
                "{op} is begun in a transaction that opened {} already: one write, one transaction",
                open.op
            ),
            at_begin(),
        );
    }
    let (signed, whole) = signed();
    let write = Context {
        op: op.into(),
        actor: actor.into(),
        device: Some(device.to_vec()),
        cause: None,
    };
    opened(write, signed, whole, None);
}

/// Holds the write a transaction opened, and lets its end settle it and
/// its savepoints hand it on or undo it.
fn opened(write: Context, signed: Option<(String, Vec<u8>)>, whole: bool, import: Option<Import>) {
    BEGUN.with(|b| {
        *b.borrow_mut() = Some(Begun {
            write,
            sub: subtransaction(),
            settled: None,
            signed,
            whole,
            import,
        })
    });
    ITEMS.with(|i| i.borrow_mut().clear());
    NEXT.set(0);
    register_xact_callback(PgXactCallbackEvent::PreCommit, settled);
    register_xact_callback(PgXactCallbackEvent::PrePrepare, settled);
    for end in [
        PgXactCallbackEvent::Commit,
        PgXactCallbackEvent::Abort,
        PgXactCallbackEvent::Prepare,
    ] {
        register_xact_callback(end, forget_begun);
    }
    // A released savepoint hands the begin, the verdict, the items judged,
    // the entries appended in it and the rows an import changed in it to
    // its parent; one rolled back undoes them.
    register_subxact_callback(PgSubXactCallbackEvent::CommitSub, |sub, parent| {
        JUDGED.with(|j| {
            j.borrow_mut()
                .iter_mut()
                .filter(|(_, s)| *s == sub)
                .for_each(|(_, s)| *s = parent)
        });
        WRITTEN.with(|w| {
            w.borrow_mut()
                .iter_mut()
                .filter(|(_, s)| *s == sub)
                .for_each(|(_, s)| *s = parent)
        });
        CHANGED.with(|c| {
            c.borrow_mut()
                .iter_mut()
                .filter(|c| c.sub == sub)
                .for_each(|c| c.sub = parent)
        });
        ITEMS.with(|i| {
            i.borrow_mut()
                .iter_mut()
                .filter(|i| i.sub == sub)
                .for_each(|i| i.sub = parent)
        });
        IMPORTED.with(|w| {
            w.borrow_mut()
                .iter_mut()
                .filter(|(_, _, s)| *s == sub)
                .for_each(|(_, _, s)| *s = parent)
        });
        BEGUN.with(|b| {
            if let Some(b) = b.borrow_mut().as_mut() {
                if b.sub == sub {
                    b.sub = parent;
                }
                if b.settled == Some(sub) {
                    b.settled = Some(parent);
                }
            }
        });
    });
    register_subxact_callback(PgSubXactCallbackEvent::AbortSub, |sub, _| {
        JUDGED.with(|j| j.borrow_mut().retain(|(_, s)| *s != sub));
        WRITTEN.with(|w| w.borrow_mut().retain(|(_, s)| *s != sub));
        CHANGED.with(|c| c.borrow_mut().retain(|c| c.sub != sub));
        ITEMS.with(|i| i.borrow_mut().retain(|i| i.sub != sub));
        IMPORTED.with(|w| w.borrow_mut().retain(|(_, _, s)| *s != sub));
        BEGUN.with(|b| {
            let mut held = b.borrow_mut();
            if held.as_ref().is_some_and(|b| b.sub == sub) {
                held.take();
                VERDICT.set(None);
            } else if let Some(b) = held.as_mut().filter(|b| b.settled == Some(sub)) {
                b.settled = None;
                VERDICT.set(None);
            }
        });
    });
}

/// The begun write's verdict is appended, in this subtransaction, whose
/// id `VERDICT` keeps as Postgres numbered it: a savepoint opened after
/// the verdict has a greater one.
fn settle() {
    let sub = subtransaction();
    BEGUN.with(|b| {
        if let Some(b) = b.borrow_mut().as_mut() {
            b.settled = Some(sub);
        }
    });
    VERDICT.set(Some(sub));
}

pub(crate) fn forget_begun() {
    BEGUN.with(|b| b.borrow_mut().take());
    WRITTEN.with(|w| w.borrow_mut().clear());
    FOLLOWS.with(|f| f.borrow_mut().clear());
    JUDGED.with(|j| j.borrow_mut().clear());
    CHANGED.with(|c| c.borrow_mut().clear());
    ITEMS.with(|i| i.borrow_mut().clear());
    NEXT.set(0);
    VERDICT.set(None);
    EFFECTS.with(|e| e.borrow_mut().clear());
    IMPORTED.with(|w| w.borrow_mut().clear());
}

/// The entries this transaction appended and stands to commit.
fn written() -> Vec<Written> {
    WRITTEN.with(|w| w.borrow().iter().map(|(e, _)| e.clone()).collect())
}

/// Keeps entry `e` as this subtransaction's, with the effects
/// `cella.follows` lets follow its op, which judge what cites it.
fn wrote(c: &SpiClient<'_>, e: Written) {
    if !FOLLOWS.with(|f| f.borrow().iter().any(|f| f.cause == e.op)) {
        let rows = spi(c.select(
            "SELECT op, required, since FROM cella.follows WHERE cause = $1",
            None,
            &[e.op.clone().into()],
        ));
        let rows: Vec<Follows> = rows
            .map(|row| Follows {
                cause: e.op.clone(),
                op: spi(row.get::<String>(1)).unwrap_or_default(),
                required: spi(row.get::<bool>(2)) == Some(true),
                since: spi(row.get::<i64>(3)).unwrap_or_default(),
            })
            .collect();
        FOLLOWS.with(|f| f.borrow_mut().extend(rows));
    }
    WRITTEN.with(|w| w.borrow_mut().push((e, subtransaction())));
}

/// Before a begun transaction commits: it appended its verdict, or it
/// rolls back. A handler that skips `submit`, or a savepoint that rolled
/// the verdict back, commits nothing; nor does a write in which a settled
/// entry lacks a settled effect it requires, nor a call of several items
/// in which a row changed after its verdict stands that no effect's
/// `follow` claims.
pub(crate) fn settled() {
    let unsettled = BEGUN.with(|b| {
        b.borrow()
            .as_ref()
            .filter(|b| b.settled.is_none())
            .map(|b| b.write.clone())
    });
    if let Some(open) = unsettled {
        refuse(
            format!(
                "{} by its actor was never submitted: a write's state commits only with its verdict",
                open.op
            ),
            "refused at commit by the notary",
        );
    }
    let after = CHANGED.with(|c| {
        c.borrow()
            .iter()
            .find(|c| !c.claimed)
            .map(|c| (c.table.clone(), c.rows))
    });
    if let (Some((table, rows)), Some(open)) = (after.filter(|_| NEXT.get() > 0), begun()) {
        refuse(
            format!(
                "{} changed {rows} row(s) of {table} after its verdict that no effect claims: a call's state is written in its items, before cella.submit, and an effect's before the cella.follow that judges it",
                open.op
            ),
            "refused at commit by the notary",
        );
    }
    let (write, follows) = (written(), FOLLOWS.with(|f| f.borrow().clone()));
    if let Some((e, op)) = log::lacking(&write, &follows) {
        refuse(
            format!(
                "{}, entry {}, settles without {op}, which it requires: forgo it with the effect refused, or refuse the write",
                e.op, e.n
            ),
            "refused at commit by the notary",
        );
    }
    spanned(&write);
}

/// The rows a begun write changed, summed by table, each with its schema.
fn changed_tables() -> Vec<(String, String, u64)> {
    CHANGED.with(|c| {
        let mut by: Vec<(String, String, u64)> = Vec::new();
        for c in c.borrow().iter() {
            match by.iter_mut().find(|(_, table, _)| *table == c.table) {
                Some(b) => b.2 += c.rows,
                None => by.push((c.schema.clone(), c.table.clone(), c.rows)),
            }
        }
        by
    })
}

/// The function that names the slices an entry may write: `(op text, n
/// bigint) → text[]`, the schemas entry `n` of `op` spans. The org core
/// registers it in `cella.span`; the notary calls it as the transaction's
/// own user.
fn span(c: &SpiClient<'_>) -> String {
    let rows = spi(c.select(
        "SELECT r.fn::text, quote_ident(p.nspname) || '.' || quote_ident(p.proname), p.provolatile = 'v',
                p.prorettype = 'text[]'::regtype AND p.proargtypes = '25 20'::oidvector, p.prosecdef
         FROM cella.span r
         CROSS JOIN LATERAL (SELECT p.proname, p.provolatile, p.prorettype, p.proargtypes, p.prosecdef, n.nspname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = r.fn OFFSET 0) p",
        Some(1),
        &[],
    ));
    if rows.is_empty() {
        refuse(
            "no span is registered, so no write commits a row of a state table: the org core registers its own in cella.span",
            "refused at commit by the notary",
        );
    }
    let row = rows.first();
    let function = spi(row.get::<String>(1)).unwrap_or_default();
    let shaped = spi(row.get::<bool>(3)) == Some(false)
        && spi(row.get::<bool>(4)) == Some(true)
        && spi(row.get::<bool>(5)) == Some(false);
    if !shaped {
        fail(format!(
            "cella: span {function} must be a stable (op text, n bigint) → text[], not security definer"
        ));
    }
    spi(row.get::<String>(2)).unwrap_or_default()
}

/// Before a begun transaction commits, after `settled`'s checks: every row
/// it changed is of a slice an entry it appended spans, the decision's,
/// an item's of its call or an effect's, as the span names them, or it
/// rolls back, naming the table. A write that changed no state row asks
/// nothing.
fn spanned(write: &[Written]) {
    let changed = changed_tables();
    let Some(open) = begun().filter(|_| !changed.is_empty()) else {
        return;
    };
    // At commit no statement holds a snapshot, so the span is read under
    // the transaction's own; an abort pops it with the rest.
    // SAFETY: plain calls of the snapshot manager, balanced below.
    let pushed = unsafe {
        let unset = !pg_sys::ActiveSnapshotSet();
        if unset {
            pg_sys::PushActiveSnapshot(pg_sys::GetTransactionSnapshot());
        }
        unset
    };
    let slices = Spi::connect(|c| {
        let call = span(c);
        let mut slices: Vec<String> = Vec::new();
        for e in write {
            let rows = spi(c.select(
                &format!("SELECT {call}($1, $2)"),
                Some(1),
                &[e.op.clone().into(), e.n.into()],
            ));
            let named = first::<Vec<Option<String>>>(rows).unwrap_or_default();
            for slice in named.into_iter().flatten() {
                if !slices.contains(&slice) {
                    slices.push(slice);
                }
            }
        }
        slices.sort();
        slices
    });
    if pushed {
        // SAFETY: pops the snapshot pushed above.
        unsafe { pg_sys::PopActiveSnapshot() };
    }
    if let Some((schema, table, rows)) = changed.iter().find(|(s, _, _)| !slices.contains(s)) {
        let spanned = if slices.is_empty() {
            "none".to_string()
        } else {
            slices.join(", ")
        };
        refuse(
            format!(
                "{} changed {rows} row(s) of {table}, a slice no entry of its write spans (it spans {spanned}): a write commits only rows of its ops' own slices and of those whose published writes they call, so {schema}'s rows change by a write of its own",
                open.op
            ),
            "refused at commit by the notary",
        );
    }
}

/// What a statement of an import's transaction did to a row of a state
/// table, each row as its JSON, every column by its name.
#[derive(Clone)]
pub enum Change {
    Insert(Value),
    Update(Value, Value),
    Delete(Value),
    Truncate,
}

/// The notary's trigger on every registered state table: a row changes
/// only inside a transaction `cella.begin` opened, while the notary
/// redacts, or where a superuser set `cella.unbound`. A write's row is
/// counted against the item open in it, for `judge` to claim; once a call
/// opened an item, a row its items' savepoints do not hold is refused
/// until the call is submitted, and one written after its verdict is an
/// effect's, for `follow` to claim, or the call is refused at commit;
/// every row is counted by its table's schema, for the span to judge.
/// In an import, it keeps what the statement did to the row, `change`, in
/// the subtransaction it did it in, for `submit_import` to bind to the
/// batch, and once the batch is appended it refuses every row
/// (`import::sealed`).
pub fn notarised(schema: &str, tab: &str, change: impl FnOnce() -> Change) {
    if let Some((_, import, appended)) = importing() {
        let table = format!("{schema}.{tab}");
        if let Err(e) = import::sealed(import.id, &table, appended && !vault::redacting()) {
            refuse(e.to_string(), "refused by the notary's trigger");
        }
        if !vault::redacting() {
            let changed = (table.clone(), change(), subtransaction());
            IMPORTED.with(|w| w.borrow_mut().push(changed));
        }
        if !import.slices.iter().any(|s| s == schema) && !vault::redacting() {
            refuse(
                format!(
                    "{schema}.{tab} is outside the slices import {} writes, {}: its mandate names the slices a batch may write",
                    import.id,
                    import.slices.join(", ")
                ),
                "refused by the notary's trigger",
            );
        }
        return;
    }
    if vault::redacting() || UNBOUND.get() {
        return;
    }
    let table = format!("{schema}.{tab}");
    if let Some(open) = begun() {
        let (sub, item) = (subtransaction(), open_item_now());
        let settled = BEGUN.with(|b| b.borrow().as_ref().is_some_and(|b| b.settled.is_some()));
        if item.is_none() && NEXT.get() > 0 && !settled {
            refuse(
                format!(
                    "{} writes {table} with no item open: each item of a call opens with cella.item first in a savepoint of its own, and its state is written before cella.judge closes it",
                    open.op
                ),
                "refused by the notary's trigger",
            );
        }
        CHANGED.with(|c| {
            let mut c = c.borrow_mut();
            match c.last_mut() {
                Some(l) if l.sub == sub && l.item == item && !l.claimed && l.table == table => {
                    l.rows += 1
                }
                _ => c.push(Changed {
                    schema: schema.into(),
                    table: table.clone(),
                    sub,
                    item,
                    claimed: false,
                    rows: 1,
                }),
            }
        });
        return;
    }
    refuse(
        format!(
            "{table} is written outside a write: state changes only in a transaction cella.begin opens and cella.submit settles"
        ),
        "refused by the notary's trigger",
    );
}

fn context() -> Option<Context> {
    WRITE.with(|c| c.borrow().clone())
}

pub fn action() -> Option<String> {
    context().map(|c| c.op)
}

pub fn actor() -> Option<String> {
    context().map(|c| c.actor)
}

pub fn device() -> Option<Vec<u8>> {
    context().and_then(|c| c.device).map(|d| d.to_vec())
}

pub fn cause() -> Option<i64> {
    context().and_then(|c| c.cause)
}

struct Registered {
    owner: String,
    function: String,
    call: String,
    body: String,
}

fn guards(c: &SpiClient<'_>, op: &str) -> Vec<Registered> {
    let rows = spi(c.select(
        "SELECT r.owner, r.fn::text, quote_ident(p.nspname) || '.' || quote_ident(p.proname),
                pg_get_functiondef(r.fn), p.provolatile = 'v',
                p.prorettype = 'text'::regtype AND p.proargtypes = '3802'::oidvector,
                p.prosecdef
         FROM cella.guard r
         CROSS JOIN LATERAL (SELECT p.proname, p.provolatile, p.prorettype, p.proargtypes, p.prosecdef, n.nspname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = r.fn OFFSET 0) p
         WHERE r.op = $1
         ORDER BY r.owner, r.fn::text",
        None,
        &[op.into()],
    ));
    rows.map(|row| {
        let text = |i| spi(row.get::<String>(i)).unwrap_or_default();
        let function = text(2);
        if spi(row.get::<bool>(5)) != Some(false) {
            fail(format!(
                "cella: guard {function} is volatile; a guard is stable or immutable"
            ));
        }
        if spi(row.get::<bool>(6)) != Some(true) {
            fail(format!(
                "cella: guard {function} must take (payload jsonb) and return text"
            ));
        }
        if spi(row.get::<bool>(7)) != Some(false) {
            fail(format!(
                "cella: guard {function} is security definer; a guard runs as {GUARDS_ROLE}"
            ));
        }
        Registered {
            owner: text(1),
            function,
            call: text(3),
            body: text(4),
        }
    })
    .collect()
}

/// The function that says whether a device is a current key of an actor:
/// `(actor text, device bytea) → text`, NULL when it is and a reason when
/// not. One feat registers it in `cella.keyring`; it runs as the guards do.
fn keyring(c: &SpiClient<'_>) -> String {
    let rows = spi(c.select(
        "SELECT k.fn::text, quote_ident(p.nspname) || '.' || quote_ident(p.proname), p.provolatile = 'v',
                p.prorettype = 'text'::regtype AND p.proargtypes = '25 17 25'::oidvector, p.prosecdef
         FROM cella.keyring k
         CROSS JOIN LATERAL (SELECT p.proname, p.provolatile, p.prorettype, p.proargtypes, p.prosecdef, n.nspname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = k.fn OFFSET 0) p",
        Some(1),
        &[],
    ));
    if rows.is_empty() {
        fail("cella: no keyring is registered, so no signature can name a current device");
    }
    let row = rows.first();
    let function = spi(row.get::<String>(1)).unwrap_or_default();
    let shaped = spi(row.get::<bool>(3)) == Some(false)
        && spi(row.get::<bool>(4)) == Some(true)
        && spi(row.get::<bool>(5)) == Some(false);
    if !shaped {
        fail(format!(
            "cella: keyring {function} must be a stable (actor text, device bytea, alg text) → text, not security definer"
        ));
    }
    spi(row.get::<String>(2)).unwrap_or_default()
}

/// The role every guard runs as: it may read the scope's schemas and
/// nothing else, and owns nothing.
const GUARDS_ROLE: &str = "cella_guards";

fn guards_role(c: &SpiClient<'_>) -> pg_sys::Oid {
    let row = spi(c.select(
        "SELECT oid FROM pg_catalog.pg_roles WHERE rolname = $1 AND NOT rolsuper AND NOT rolbypassrls",
        Some(1),
        &[GUARDS_ROLE.into()],
    ));
    spi(row.first().get_one::<pg_sys::Oid>()).unwrap_or_else(|| {
        fail(format!(
            "cella: no role {GUARDS_ROLE}, or it is a superuser or bypasses row security"
        ))
    })
}

/// Runs a guard as the guards role, in a security-restricted operation, as
/// Postgres runs a security-definer function or a maintenance command:
/// `submit` is a security-definer function, where `SET ROLE` is refused.
/// The previous user is restored on return and on unwind; an abort
/// restores it too.
struct AsGuards {
    user: pg_sys::Oid,
    context: i32,
}

impl AsGuards {
    fn enter(role: pg_sys::Oid) -> Self {
        let mut user = pg_sys::InvalidOid;
        let mut context = 0;
        let restricted = (pg_sys::SECURITY_LOCAL_USERID_CHANGE
            | pg_sys::SECURITY_RESTRICTED_OPERATION)
            .cast_signed();
        // SAFETY: plain reads and writes of the backend's user id and
        // security context, with no error path.
        unsafe {
            pg_sys::GetUserIdAndSecContext(&raw mut user, &raw mut context);
            pg_sys::SetUserIdAndSecContext(role, context | restricted);
        }
        Self { user, context }
    }
}

impl Drop for AsGuards {
    fn drop(&mut self) {
        // SAFETY: restores what `enter` read.
        unsafe { pg_sys::SetUserIdAndSecContext(self.user, self.context) }
    }
}

/// The signed envelope a handler passes with each write: the request the
/// member signed, the device's signature on it and the algorithm it names,
/// none for Ed25519.
struct Signed {
    request: Value,
    device: Vec<u8>,
    alg: Option<String>,
    salt: String,
    nonce: String,
    sig: Vec<u8>,
}

impl Signed {
    /// The algorithm the proof names, Ed25519 where it names none, or none
    /// where it names one the notary does not verify.
    fn named(&self) -> Option<Alg> {
        self.alg.as_deref().map_or(Some(Alg::Ed25519), Alg::named)
    }
}

fn signed(v: &Value) -> Option<Signed> {
    let bytes = |k: &str| unhex(v.get(k)?.as_str()?);
    Some(Signed {
        request: v.get("request")?.clone(),
        device: bytes("device")?,
        alg: match v.get("alg") {
            None => None,
            Some(c) => Some(c.as_str()?.to_string()),
        },
        salt: v.get("salt")?.as_str()?.to_string(),
        nonce: v.get("nonce")?.as_str()?.to_string(),
        sig: bytes("sig")?,
    })
}

/// Checks what a write carries before the head's lock: that it is signed,
/// that the transaction began it, by the same op, actor, device, nonce and
/// signature, and the member's signature over the scope, the op, the
/// actor, the device, the salted request's digest and the nonce; returns
/// the envelope and that digest.
fn ingress(op: &str, actor: &str, envelope: &JsonB) -> (Signed, [u8; 32]) {
    let at_ingress = || format!("{op} refused at ingress, before any guard");
    let Some(s) = signed(&envelope.0) else {
        refuse(
            format!(
                "{op} is not signed: a write carries its request, device, salt, nonce and sig in hex"
            ),
            at_ingress(),
        );
    };
    // The verdict settles the write the transaction began, and no other.
    match begun() {
        None => refuse(
            format!(
                "{op} was not begun: a write opens with cella.begin(op, actor, signed) before its state"
            ),
            at_ingress(),
        ),
        Some(open)
            if open.op != op
                || open.actor != actor
                || open.device.as_deref() != Some(s.device.as_slice()) =>
        {
            refuse(
                format!(
                    "{op} by its actor is not the write this transaction began, {} by its actor",
                    open.op
                ),
                at_ingress(),
            )
        }
        Some(_) => {}
    }
    match BEGUN.with(|b| b.borrow().as_ref().map(|b| b.signed.clone())) {
        Some(None) => refuse(
            format!("{op} was rehearsed, not begun: a dry run settles nothing"),
            at_ingress(),
        ),
        Some(Some((nonce, sig))) if nonce != s.nonce || sig != s.sig => refuse(
            format!(
                "{op} is signed otherwise than the write this transaction began: a write settles with the signature it began with"
            ),
            at_ingress(),
        ),
        _ => {}
    }
    let request = checked(op, actor, &s, at_ingress);
    (s, request)
}

/// The member's signature over the scope, the op, the actor, the device,
/// the salted request's digest and the nonce, refused where it does not
/// check, in the words `at` says where; returns that digest.
fn checked(op: &str, actor: &str, s: &Signed, at: impl Fn() -> String) -> [u8; 32] {
    // The proof names the algorithm it signed on, Ed25519 where it names none,
    // and its signature is verified on that algorithm, never on one the key's
    // length suggests; the keyring checks under the head's lock that the
    // device's line names the same.
    let Some(alg) = s.named() else {
        refuse(
            format!(
                "{op} is signed on algorithm {}, which the notary does not verify: sign on ed25519 or p256",
                s.alg.as_deref().unwrap_or_default()
            ),
            at(),
        );
    };
    if !alg.fits(&s.device) {
        refuse(
            format!(
                "{op} is signed as {} by device {}, whose key is no {} key: sign it on the algorithm its line in the keyring names",
                alg.said(),
                &hex(&s.device)[..16],
                alg.said()
            ),
            at(),
        );
    }
    let scope = scope();
    let request = sign::request_digest(&s.request, &s.salt)
        .unwrap_or_else(|e| refuse(format!("the request: {e}"), at()));
    let asked = Request {
        scope: &scope,
        op,
        actor,
        device: &s.device,
        alg,
        digest: request,
        nonce: &s.nonce,
    };
    if let Err(e) = asked.verify(&s.sig) {
        refuse(
            format!(
                "{e}: {op} by its actor from device {}",
                &hex(&s.device)[..16]
            ),
            at(),
        );
    }
    request
}

/// Under the head's lock, so a revocation or a use of the same nonce that
/// committed first is seen: the keyring says the device is a current key
/// of the actor, or for the scope's own write the notary that its key in
/// office signed it on an op it may, and no receipt of the device holds
/// the nonce.
fn admit(
    c: &SpiClient<'_>,
    role: pg_sys::Oid,
    op: &str,
    actor: &str,
    s: &Signed,
    after: &dyn Fn(&str) -> String,
) {
    if let Some(why) = unkeyed(c, role, op, actor, s) {
        refuse(why, after(keyed_by(actor)));
    }
    spent(c, s, after);
}

/// What judges whether a device may sign as `actor`: the keyring, or the
/// notary for the scope's own write.
fn keyed_by(actor: &str) -> &'static str {
    if actor == scope() {
        "the notary"
    } else {
        "the keyring"
    }
}

/// Why the keyring holds the device no current key of the actor, or none
/// where it does. The scope's own address is no person's, and the keyring
/// is never asked of it: a write as the scope is signed by the key in
/// office, on an op `cella.scope_acts` lists, or refused.
fn unkeyed(
    c: &SpiClient<'_>,
    role: pg_sys::Oid,
    op: &str,
    actor: &str,
    s: &Signed,
) -> Option<String> {
    if actor == scope() {
        return unscoped(c, op, s);
    }
    let current = keyring(c);
    let _as = AsGuards::enter(role);
    let rows = spi(c.select(
        &format!("SELECT {current}($1, $2, $3)"),
        Some(1),
        &[
            actor.into(),
            s.device.to_vec().into(),
            s.named().unwrap_or(Alg::Ed25519).name().into(),
        ],
    ));
    first::<String>(rows)
}

/// Why the scope may not sign `op` as `s` is signed, or none where it may:
/// by the key in office, in Ed25519, on an op a slice lists in
/// `cella.scope_acts`.
fn unscoped(c: &SpiClient<'_>, op: &str, s: &Signed) -> Option<String> {
    if s.named() != Some(Alg::Ed25519) || s.device != public_key() {
        return Some(format!(
            "{op} is signed as the scope from device {}, which is not the scope's key in office: the scope signs only with its key in office",
            &hex(&s.device)[..16]
        ));
    }
    if !scope_acts(c, op) {
        return Some(unlisted(op));
    }
    None
}

/// Whether a slice lists `op` in `cella.scope_acts`, as one the scope signs.
fn scope_acts(c: &SpiClient<'_>, op: &str) -> bool {
    let rows = spi(c.select(
        "SELECT op FROM cella.scope_acts WHERE op = $1",
        Some(1),
        &[op.into()],
    ));
    first::<String>(rows).is_some()
}

fn unlisted(op: &str) -> String {
    format!(
        "{op} is no action the scope signs: the scope signs only the actions a slice lists in cella.scope_acts, and a person signs every other"
    )
}

/// Opens the scope's own write, the one kind no person signs: signs
/// `request` as the scope with the key in office, its actor the scope's
/// address and its device the key's public half, under its own tag, with a
/// salt and a nonce drawn from Postgres's strong random source, then begins
/// the write with it as `begin` does, and returns the envelope `submit`
/// takes. An op `cella.scope_acts` does not list is refused before
/// anything is signed.
pub fn begin_as_scope(op: &str, request: &JsonB) -> JsonB {
    let at_begin = || format!("{op} refused at begin, before its state");
    if !Spi::connect(|c| scope_acts(c, op)) {
        refuse(unlisted(op), at_begin());
    }
    let scope = scope();
    let device = public_key();
    let salt = hex(&vault::random::<32>());
    let nonce = hex(&vault::random::<16>());
    let digest = sign::request_digest(&request.0, &salt)
        .unwrap_or_else(|e| refuse(format!("the request: {e}"), at_begin()));
    let asked = Request {
        scope: &scope,
        op,
        actor: &scope,
        device: &device,
        alg: Alg::Ed25519,
        digest,
        nonce: &nonce,
    };
    let sig = with_key(|k| k.sign_as_scope(&asked))
        .unwrap_or_else(|e| refuse(format!("{op} as the scope: {e}"), at_begin()));
    let envelope = JsonB(serde_json::json!({
        "request": request.0,
        "device": hex(&device),
        "salt": salt,
        "nonce": nonce,
        "sig": hex(&sig),
    }));
    begin(op, &scope, &envelope);
    envelope
}

/// Whether the write being judged is the scope's own: its actor the
/// scope's address and its device the key in office, which `begin` and
/// `submit` accept only on an op `cella.scope_acts` lists. False outside a
/// write and while an effect is judged, whatever its decision, so a guard
/// holds no effect by it.
pub fn by_scope() -> bool {
    context().is_some_and(|c| {
        c.cause.is_none()
            && c.actor == scope()
            && c.device.as_deref() == Some(public_key().as_slice())
    })
}

/// Refuses a nonce a receipt of the device already holds: a signature
/// counts once.
fn spent(c: &SpiClient<'_>, s: &Signed, after: &dyn Fn(&str) -> String) {
    let used = spi(c.select(
        "SELECT n FROM cella.receipt WHERE device = $1 AND nonce = $2",
        Some(1),
        &[s.device.to_vec().into(), s.nonce.clone().into()],
    ));
    if let Some(earlier) = first::<i64>(used) {
        refuse(
            format!(
                "nonce {} was already counted, at receipt {earlier}: a signature counts once",
                s.nonce
            ),
            after("the notary"),
        );
    }
}

pub fn submit(op: &str, payload: &JsonB, actor: &str, envelope: &JsonB) -> i64 {
    // A write that opened an item is a call of items, which only the
    // call's submit settles: a call of one's entry would sign a payload
    // of its own beside the state `judge` claimed for its items.
    let opened = NEXT.get();
    if opened > 0 {
        refuse(
            format!(
                "{op} is submitted as a call of one in a write that opened {opened} item{} with cella.item: a call of items is settled by cella.submit(op, items, refused, actor, signed, atomic)",
                if opened == 1 { "" } else { "s" }
            ),
            format!("{op} refused at ingress, before any guard"),
        );
    }
    let (s, request) = ingress(op, actor, envelope);
    if let Err(e) = sign::restates(&s.request, &payload.0) {
        refuse(
            format!("{e}: {op} by its actor"),
            format!("{op} refused at ingress, before any guard"),
        );
    }
    unimported(
        op,
        &payload.0,
        &format!("{op} refused at ingress, before any guard"),
    );
    let date = iso(verdict_date());
    Spi::connect_mut(|c| {
        let (last, prev) = lock_head(c);
        let n = last + 1;
        let after = |by: &str| format!("{op} refused by {by} after verdict {}", n - 1);

        let role = guards_role(c);
        let _during = During::enter(Context {
            op: op.into(),
            actor: actor.into(),
            device: Some(s.device.clone()),
            cause: None,
        });
        admit(c, role, op, actor, &s, &after);

        // Personal values out of the payload, under the head's lock, so an
        // erasure that settled first is seen: what the log keeps, and what
        // the guards judge, holds commitments in their place.
        let (number, time) = taken();
        let form = vault::logged(c, &payload.0, number, &date);
        let registered = judge(c, role, op, &form, &after);
        seal(
            c,
            Sealed {
                n,
                prev,
                op,
                actor,
                date: &date,
                number,
                time,
                s: &s,
                request,
                form,
                registered: &registered,
            },
        );
        n
    })
}

/// The item open in this write: one `cella.item` opened in a savepoint
/// still under the call's and `judge` has not closed.
fn open_item_now() -> Option<usize> {
    let call = BEGUN.with(|b| b.borrow().as_ref().map(|b| b.sub));
    ITEMS.with(|i| {
        i.borrow()
            .iter()
            .rev()
            .find(|i| !i.judged && Some(i.sub) != call)
            .map(|i| i.place)
    })
}

/// Opens the item at `place` of the call this transaction began, first in
/// the item's own savepoint, before its state: until `judge` closes it,
/// every row the trigger counts is its. One savepoint opens one item, in
/// the call's order, and never while another is open, so two items never
/// share a savepoint and no judgment claims another item's rows.
pub fn open_item(place: i32) {
    let Some(open) = begun() else {
        refuse(
            "an item is opened only in a write: a call opens with cella.begin(op, actor, signed) before its items",
            "refused at ingress, before any guard",
        );
    };
    let at_ingress = || format!("{} refused at ingress, before any guard", open.op);
    let (call, settled) = BEGUN.with(|b| {
        let b = b.borrow();
        let b = b.as_ref();
        (b.map(|b| b.sub), b.is_some_and(|b| b.settled.is_some()))
    });
    if settled {
        refuse(
            format!(
                "{} is submitted already: a call's items are opened before its verdict",
                open.op
            ),
            at_ingress(),
        );
    }
    let sub = subtransaction();
    if call == Some(sub) {
        refuse(
            format!(
                "{} opens item {place} at the call's own level: each item is opened, written and judged in a savepoint of its own, under the call's",
                open.op
            ),
            at_ingress(),
        );
    }
    if let Some(held) = ITEMS.with(|i| i.borrow().iter().find(|i| i.sub == sub).map(|i| i.place)) {
        refuse(
            format!(
                "{} opens item {place} in the savepoint that opened item {held}: one savepoint holds one item, so a refused item's savepoint is rolled back before the next item opens",
                open.op
            ),
            at_ingress(),
        );
    }
    if let Some(held) = open_item_now() {
        refuse(
            format!(
                "{} opens item {place} while item {held} is open: an item is judged or rolled back before the next opens",
                open.op
            ),
            at_ingress(),
        );
    }
    let next = NEXT.get();
    if usize::try_from(place).ok() != Some(next) {
        refuse(
            format!(
                "{} opens item {place} out of the call's order: the next item is {next}",
                open.op
            ),
            at_ingress(),
        );
    }
    ITEMS.with(|i| {
        i.borrow_mut().push(Opened {
            place: next,
            sub,
            judged: false,
        })
    });
    NEXT.set(next + 1);
}

/// Judges the item its savepoint opened, last in that savepoint, after
/// its state: under the head's lock, its personal values
/// committed under the call's receipt, every guard registered for the op
/// runs on it. A refusal raises SQLSTATE 09000 with the guard's reason,
/// and the handler rolls back to the item's savepoint; an item judged in a
/// savepoint rolled back is judged no longer.
pub fn judge_item(payload: &JsonB) {
    let Some(open) = begun() else {
        refuse(
            "an item is judged only in a write: a call opens with cella.begin(op, actor, signed) before its items",
            "refused at ingress, before any guard",
        );
    };
    if BEGUN.with(|b| b.borrow().as_ref().is_some_and(|b| b.settled.is_some())) {
        refuse(
            format!(
                "{} is submitted already: a call's items are judged before its verdict",
                open.op
            ),
            "refused at ingress, before any guard",
        );
    }
    let sub = subtransaction();
    if BEGUN.with(|b| b.borrow().as_ref().is_some_and(|b| b.sub == sub)) {
        refuse(
            format!(
                "{} judges an item at the call's own level: each item is written and judged in a savepoint of its own, under the call's",
                open.op
            ),
            "refused at ingress, before any guard",
        );
    }
    let place = ITEMS.with(|i| {
        i.borrow()
            .iter()
            .find(|i| i.sub == sub && !i.judged)
            .map(|i| i.place)
    });
    let Some(place) = place else {
        refuse(
            format!(
                "{} judges an item its savepoint never opened: each item opens with cella.item(place) first in a savepoint of its own, and is judged once, last in it",
                open.op
            ),
            "refused at ingress, before any guard",
        );
    };
    let date = iso(verdict_date());
    Spi::connect_mut(|c| {
        let (last, _) = lock_head(c);
        let op = open.op.clone();
        let after = |by: &str| format!("{op} refused by {by} after verdict {last}");
        let role = guards_role(c);
        let _during = During::enter(open.clone());
        let (number, _) = taken();
        let form = vault::logged(c, &payload.0, number, &date);
        judge(c, role, &op, &form, &after);
        // The item is accepted and closed: it claims its own rows alone.
        CHANGED.with(|c| {
            c.borrow_mut()
                .iter_mut()
                .filter(|c| c.item == Some(place))
                .for_each(|c| c.claimed = true)
        });
        ITEMS.with(|i| {
            i.borrow_mut()
                .iter_mut()
                .filter(|i| i.place == place)
                .for_each(|i| i.judged = true)
        });
        JUDGED.with(|j| {
            j.borrow_mut().push((
                Judged {
                    place,
                    payload: payload.0.clone(),
                    form,
                },
                sub,
            ));
        });
    });
}

/// An item of a call its handler refused, rolled back to its savepoint:
/// its place in the call, the reason and what would fix it.
struct Refusal {
    item: usize,
    reason: String,
    fix: Option<String>,
}

fn refusals(op: &str, refused: &Value, count: usize) -> Vec<Refusal> {
    let at_ingress = || format!("{op} refused at ingress, before any guard");
    let Some(listed) = refused.as_array() else {
        refuse(
            format!("{op}'s refused items are not a list of {{item, reason, fix}}"),
            at_ingress(),
        );
    };
    let mut out: Vec<Refusal> = Vec::with_capacity(listed.len());
    for r in listed {
        let item = r
            .get("item")
            .and_then(Value::as_u64)
            .and_then(|i| usize::try_from(i).ok());
        let reason = r
            .get("reason")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty());
        let (Some(item), Some(reason)) = (item, reason) else {
            refuse(
                format!("{op}'s refused item {r} names no item by its place or gives no reason"),
                at_ingress(),
            );
        };
        if item >= count || out.iter().any(|o| o.item == item) {
            refuse(
                format!(
                    "{op}'s refused item {item} is not an item of its call of {count}, or is refused twice"
                ),
                at_ingress(),
            );
        }
        out.push(Refusal {
            item,
            reason: reason.to_string(),
            fix: r.get("fix").and_then(Value::as_str).map(str::to_string),
        });
    }
    out.sort_by_key(|r| r.item);
    out
}

/// Each refused item, by its place and reason, for a refusal of the whole
/// call.
fn listed(refused: &[Refusal]) -> String {
    refused
        .iter()
        .map(|r| format!("item {}: {}", r.item, r.reason))
        .collect::<Vec<_>>()
        .join("; ")
}

/// Settles a call of several items as one entry, signed once: `items` the
/// call's payloads in its order, `refused` those its handler rolled back
/// to their savepoints, each `{item, reason, fix}`, and the member's one
/// signature over the call's requests together, one per item. Every other
/// item is applied, and must be one `judge_item` accepted in this write,
/// in the call's order. An atomic call with any item refused, or a call
/// where none applied, is refused whole, as a call of one is.
pub fn submit_call(
    op: &str,
    items: &JsonB,
    refused: &JsonB,
    actor: &str,
    envelope: &JsonB,
    atomic: bool,
) -> i64 {
    let at_ingress = || format!("{op} refused at ingress, before any guard");
    let (s, request) = ingress(op, actor, envelope);
    let Some(items) = items.0.as_array().filter(|i| !i.is_empty()) else {
        refuse(
            format!("{op}'s call holds no items: a call is a list of one item or more"),
            at_ingress(),
        );
    };
    let Some(asked) = s.request.as_array().filter(|r| r.len() == items.len()) else {
        refuse(
            format!(
                "{op}'s signed request is not a list of its {} items' requests",
                items.len()
            ),
            at_ingress(),
        );
    };
    for (i, (asked, item)) in asked.iter().zip(items).enumerate() {
        if let Err(e) = sign::restates(asked, item) {
            refuse(format!("{e}: {op} by its actor, item {i}"), at_ingress());
        }
    }
    let refused = refusals(op, &refused.0, items.len());
    if atomic && !refused.is_empty() {
        refuse(
            format!(
                "{op} is atomic and {} of its {} items were refused, so none applied: {}",
                refused.len(),
                items.len(),
                listed(&refused)
            ),
            at_ingress(),
        );
    }
    if refused.len() == items.len() {
        refuse(
            format!(
                "none of {op}'s {} items applied: {}",
                items.len(),
                listed(&refused)
            ),
            at_ingress(),
        );
    }
    // Each applied item is one the notary judged under its savepoint, in
    // the call's order, and no other item was judged.
    let judged: Vec<Judged> = JUDGED.with(|j| j.borrow().iter().map(|(j, _)| j.clone()).collect());
    let applied: Vec<usize> = (0..items.len())
        .filter(|i| !refused.iter().any(|r| r.item == *i))
        .collect();
    let as_judged = |i: usize, j: &Judged| j.place == i && items[i] == j.payload;
    if judged.len() != applied.len() || applied.iter().zip(&judged).any(|(i, j)| !as_judged(*i, j))
    {
        let missing = applied
            .iter()
            .enumerate()
            .find(|(k, i)| judged.get(*k).is_none_or(|j| !as_judged(**i, j)))
            .map_or(applied.len(), |(_, i)| *i);
        refuse(
            format!(
                "{op}'s item {missing} is applied but not as the notary judged it: each applied item is judged by cella.judge, in the call's order, last in its savepoint"
            ),
            at_ingress(),
        );
    }
    // Every row the call changed is an accepted item's: a refused item's
    // savepoint rolled back, and its rows with it.
    let unclaimed = CHANGED.with(|c| {
        c.borrow()
            .iter()
            .find(|c| !c.claimed)
            .map(|c| (c.table.clone(), c.item, c.rows))
    });
    if let Some((table, item, rows)) = unclaimed {
        let written = item.map_or("outside its items".into(), |i| format!("item {i}"));
        refuse(
            format!(
                "{op} changed {rows} row(s) of {table} that no accepted item claims, written {written}: a refused item's state is rolled back to its savepoint, and an applied item's is judged last in it"
            ),
            format!("{op} refused by the notary before its verdict"),
        );
    }
    let mut kept = judged.into_iter();
    let call: Vec<Value> = (0..items.len())
        .map(|i| match refused.iter().find(|r| r.item == i) {
            Some(r) => json!({ "$refused": { "reason": r.reason, "fix": r.fix } }),
            None => kept
                .next()
                .map(|j| j.form)
                .unwrap_or_else(|| fail("cella: a judged item went missing")),
        })
        .collect();
    let form = json!({ CALL: call });

    let date = iso(verdict_date());
    Spi::connect_mut(|c| {
        let (last, prev) = lock_head(c);
        let n = last + 1;
        let after = |by: &str| format!("{op} refused by {by} after verdict {}", n - 1);
        let role = guards_role(c);
        let _during = During::enter(Context {
            op: op.into(),
            actor: actor.into(),
            device: Some(s.device.clone()),
            cause: None,
        });
        admit(c, role, op, actor, &s, &after);
        let (number, time) = taken();
        // The guards judged each applied item under its savepoint; the
        // entry names them as it names a call of one's.
        let registered = guards(c, op);
        seal(
            c,
            Sealed {
                n,
                prev,
                op,
                actor,
                date: &date,
                number,
                time,
                s: &s,
                request,
                form,
                registered: &registered,
            },
        );
        n
    })
}

/// A call's entry, judged and ready to sign: its number, the hash it
/// chains on, its receipt's number and time, the envelope and the
/// request's digest, the logged payload and the guards that judged it.
struct Sealed<'a> {
    n: i64,
    prev: [u8; 32],
    op: &'a str,
    actor: &'a str,
    date: &'a str,
    number: i64,
    time: String,
    s: &'a Signed,
    request: [u8; 32],
    form: Value,
    registered: &'a [Registered],
}

/// Stamps an entry's logged payload with the version of each domain event
/// its op makes, as `cella.event_version` registers them: `$v`, `{event:
/// version}`, under the payload's digest, so a version once written never
/// changes and `verify_log` holds it. Only the notary writes one: the
/// vault refuses a payload's own `$v` as a key it reserves, and the stamp
/// replaces any it finds; an op with no version registered, as core's, is
/// stamped with none.
fn stamp(c: &SpiClient<'_>, op: &str, form: &mut Value) {
    let Some(form) = form.as_object_mut() else {
        return;
    };
    form.remove(VERSIONS);
    let rows = spi(c.select(
        "SELECT event, version FROM cella.event_version WHERE op = $1 ORDER BY event",
        None,
        &[op.into()],
    ));
    let versions: serde_json::Map<String, Value> = rows
        .map(|row| {
            (
                spi(row.get::<String>(1)).unwrap_or_default(),
                json!(spi(row.get::<i32>(2)).unwrap_or_default()),
            )
        })
        .collect();
    if !versions.is_empty() {
        form.insert(VERSIONS.into(), Value::Object(versions));
    }
}

/// Signs the receipt, keeping the request's salt, and appends the entry
/// naming it: the write's verdict, settled; returns its hash.
fn seal(c: &mut SpiClient<'_>, w: Sealed<'_>) -> [u8; 32] {
    let Sealed {
        n,
        prev,
        op,
        actor,
        date,
        number,
        time,
        s,
        request,
        mut form,
        registered,
    } = w;
    stamp(c, op, &mut form);
    let digest =
        log::payload_digest(&form).unwrap_or_else(|e| fail(format!("cella: payload: {e}")));
    let receipt = Receipt {
        n: number,
        op: op.into(),
        actor: actor.into(),
        device: s.device.clone(),
        alg: s.named().unwrap_or(Alg::Ed25519),
        nonce: s.nonce.clone(),
        request,
        signature: s.sig.clone(),
        payload: digest,
        time,
    };
    let key = signer(c, n);
    let receipt_hash = receipt.hash();
    let receipt_sig = with_key(|k| k.sign(&receipt_hash));
    // The receipt keeps the entry that names it, appended below.
    spi(c.update(
        "INSERT INTO cella.receipt (n, op, actor, device, nonce, request, signature, payload, at, hash, sig, key, salt, entry, alg)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)",
        None,
        &[
            number.into(),
            op.into(),
            actor.into(),
            s.device.to_vec().into(),
            s.nonce.clone().into(),
            request.to_vec().into(),
            s.sig.to_vec().into(),
            digest.to_vec().into(),
            receipt.time.clone().into(),
            receipt_hash.to_vec().into(),
            receipt_sig.to_vec().into(),
            key.into(),
            s.salt.clone().into(),
            n.into(),
            receipt.alg.name().into(),
        ],
    ));

    let basis = Basis::Receipt {
        n: number,
        hash: receipt_hash,
    };
    let hash = append(
        c,
        Appended {
            n,
            prev,
            op,
            actor,
            date,
            digest,
            form,
            basis,
            registered,
            key,
        },
    );
    wrote(
        c,
        Written {
            n,
            op: op.into(),
            hash,
            cause: None,
            settled: true,
            depth: 0,
        },
    );
    settle();
    hash
}

/// Runs every guard registered for `op` on the logged payload, as the
/// guards role, refusing with the first reason one gives; returns them.
fn judge(
    c: &SpiClient<'_>,
    role: pg_sys::Oid,
    op: &str,
    form: &Value,
    after: &dyn Fn(&str) -> String,
) -> Vec<Registered> {
    let registered = guards(c, op);
    for r in &registered {
        let arg = JsonB(form.clone());
        let reason = {
            let _as = AsGuards::enter(role);
            let rows = spi(c.select(&format!("SELECT {}($1)", r.call), Some(1), &[arg.into()]));
            first::<String>(rows)
        };
        if let Some(reason) = reason {
            refuse(reason, after(&format!("{} ({})", r.function, r.owner)));
        }
    }
    registered
}

/// An entry to append: what its hash covers, its logged payload and the
/// guards that judged it.
struct Appended<'a> {
    n: i64,
    prev: [u8; 32],
    op: &'a str,
    actor: &'a str,
    date: &'a str,
    digest: [u8; 32],
    form: Value,
    basis: Basis,
    registered: &'a [Registered],
    key: i32,
}

/// Hashes, signs and appends an entry under the head's lock, keeping the
/// texts of its guards, and moves the head to it; returns its hash.
fn append(c: &mut SpiClient<'_>, a: Appended<'_>) -> [u8; 32] {
    let guards: Vec<Guard> = a
        .registered
        .iter()
        .map(|r| Guard {
            owner: r.owner.clone(),
            function: r.function.clone(),
            text: log::guard_digest(&r.body),
        })
        .collect();
    let entry = Entry {
        n: a.n,
        op: a.op.into(),
        actor: a.actor.into(),
        date: a.date.into(),
        payload: a.digest,
        basis: a.basis,
        guards,
    };
    let hash = log::hash(&a.prev, &entry).unwrap_or_else(|e| fail(format!("cella: {e}")));
    let sig = with_key(|k| k.sign(&hash));

    for (r, guard) in a.registered.iter().zip(&entry.guards) {
        spi(c.update(
            "INSERT INTO cella.guard_text (hash, fn, body) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
            None,
            &[guard.text.to_vec().into(), r.function.clone().into(), r.body.clone().into()],
        ));
    }
    let listed: Vec<Value> = entry
        .guards
        .iter()
        .map(|r| json!({ "owner": r.owner, "function": r.function, "text": hex(&r.text) }))
        .collect();
    let (receipt, cause, cause_hash, settled) = match &entry.basis {
        Basis::Receipt { n, .. } => (Some(*n), None, None, true),
        Basis::Cause { n, hash, settled } => (None, Some(*n), Some(hash.to_vec()), *settled),
    };
    spi(c.update(
        "INSERT INTO cella.log (n, op, actor, date, payload, form, receipt, guards, prev, hash, sig, key, cause, cause_hash, settled)
         VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)",
        None,
        &[
            a.n.into(),
            a.op.into(),
            a.actor.into(),
            a.date.into(),
            a.digest.to_vec().into(),
            JsonB(a.form).into(),
            receipt.into(),
            JsonB(Value::Array(listed)).into(),
            a.prev.to_vec().into(),
            hash.to_vec().into(),
            sig.to_vec().into(),
            a.key.into(),
            cause.into(),
            cause_hash.into(),
            settled.into(),
        ],
    ));
    spi(c.update(
        "UPDATE cella.head SET n = $1, hash = $2",
        None,
        &[a.n.into(), hash.to_vec().into()],
    ));
    if a.n % i64::from(HEAD_EVERY.get()) == 0 {
        sign_head(c, a.n, &hash, a.key);
    }
    hash
}

/// Signs the head at entry `n`, whose hash is `hash`, with the key in
/// office, signer `key`, in every algorithm it holds, beside the log:
/// its keys beside its own Ed25519 one are kept the first time each signs,
/// and refused where the one kept is another than its key file holds.
fn sign_head(c: &mut SpiClient<'_>, n: i64, hash: &[u8; 32], key: i32) {
    let scope = scope();
    let (heads, held) = with_key(|k| {
        let heads = k
            .head(&scope, n, hash)
            .unwrap_or_else(|e| fail(format!("cella: the head at {n}: {e}")));
        let held: Vec<(Alg, Vec<u8>)> = Alg::SIGNED
            .iter()
            .filter(|&&a| a != Alg::Ed25519)
            .map(|&a| (a, k.public_in(a)))
            .collect();
        (heads, held)
    });
    for (alg, public) in held {
        spi(c.update(
            "INSERT INTO cella.signer_key (signer, alg, public) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
            None,
            &[key.into(), alg.name().into(), public.clone().into()],
        ));
        let kept = spi(c.select(
            "SELECT public = $3 FROM cella.signer_key WHERE signer = $1 AND alg = $2",
            Some(1),
            &[key.into(), alg.name().into(), public.into()],
        ));
        if first::<bool>(kept) != Some(true) {
            fail(format!(
                "cella: signer {key}'s {} key is not the one its key file holds: a key file changes whole, by a new key, never one seed of it",
                alg.name()
            ));
        }
    }
    for (alg, sig) in heads {
        spi(c.update(
            "INSERT INTO cella.signed_head (n, alg, key, sig) VALUES ($1, $2, $3, $4)",
            None,
            &[n.into(), alg.name().into(), key.into(), sig.into()],
        ));
    }
}

/// The entry `op` would follow, its hash, and the depth the effect would
/// stand at, or a refusal saying why it may not: the entry is this
/// write's, settled where the effect settles, fewer than five effects from
/// its decision, and `cella.follows` lets `op` follow it.
fn cited(op: &str, cause: i64, settles: bool, after: &str) -> ([u8; 32], u8) {
    let (write, follows) = (written(), FOLLOWS.with(|f| f.borrow().clone()));
    match log::may_follow(&write, &follows, op, cause, settles) {
        Ok((c, depth)) => (c.hash, depth),
        Err(why) => {
            let of = write
                .iter()
                .find(|w| w.n == cause)
                .map_or_else(String::new, |w| w.op.clone());
            refuse(
                match why {
                    Unfollowed::Elsewhere => {
                        format!(
                            "{op} cites entry {cause}, which this write did not append: an effect follows an entry of its own write"
                        )
                    }
                    Unfollowed::Forgone => {
                        format!(
                            "{op} cites entry {cause}, {of}, which was forgone: a settled effect follows a settled entry"
                        )
                    }
                    Unfollowed::Deep => {
                        format!(
                            "{op} would be {} effects from its decision: a write goes {DEEPEST} deep at most",
                            DEEPEST + 1
                        )
                    }
                    Unfollowed::Unregistered => {
                        format!("{op} may not follow {of}: cella.follows registers no such effect")
                    }
                },
                after.to_string(),
            )
        }
    }
}

/// Appends an effect of the write this transaction began: an entry with no
/// signature of its own, on the authority of entry `cause`, which the
/// transaction appended and whose op `cella.follows` lets `op` follow.
/// Its guards run as `submit`'s do, with its decision's actor, no device
/// and `cella.cause()` set; a refusal raises 09000, so the handler rolls
/// back to its savepoint and calls `forgo`. Its payload names no
/// `$cause`: no request signs one, and the entry it follows is `cause`.
pub fn follow(op: &str, payload: &JsonB, cause: i64) -> i64 {
    unimported(
        op,
        &payload.0,
        &format!("{op} refused at ingress, before any guard"),
    );
    let open = begun().unwrap_or_else(|| {
        refuse(
            format!("{op} follows no write: an effect is appended in the transaction of the decision it follows"),
            format!("{op} refused at ingress, before any guard"),
        )
    });
    if payload.0.get(cella_guards::vault::CAUSE).is_some() {
        refuse(
            format!(
                "{op} is an effect, whose payload names no {}: no request signs one, and the entry it follows is its cause",
                cella_guards::vault::CAUSE
            ),
            format!("{op} refused at ingress, before any guard"),
        );
    }
    // An effect of a call of several items is appended in a savepoint of
    // its own, opened after the call's verdict, so the rows it claims are
    // those written in it: never a row the call wrote after its verdict,
    // at its own level or in a savepoint opened before it, nor another
    // effect's.
    let sub = subtransaction();
    if NEXT.get() > 0 {
        if VERDICT.get().is_none_or(|v| sub <= v) {
            refuse(
                format!(
                    "{op} follows entry {cause} outside a savepoint of its own: an effect of a call of several items is written and followed in a savepoint opened after the call's verdict, so it claims no row the call wrote"
                ),
                format!("{op} refused at ingress, before any guard"),
            );
        }
        if EFFECTS.with(|e| e.borrow().contains(&sub)) {
            refuse(
                format!(
                    "{op} follows entry {cause} in the savepoint of an earlier effect: one savepoint holds one effect of a call of several items, so no effect claims another's rows"
                ),
                format!("{op} refused at ingress, before any guard"),
            );
        }
    }
    let date = iso(verdict_date());
    Spi::connect_mut(|c| {
        let (last, prev) = lock_head(c);
        let n = last + 1;
        let after = |by: &str| format!("{op} refused by {by} after verdict {last}");
        let (hash, depth) = cited(op, cause, true, &after("the notary"));
        let role = guards_role(c);
        let _during = During::enter(Context {
            op: op.into(),
            actor: open.actor.clone(),
            device: None,
            cause: Some(cause),
        });
        // Its personal values are committed to under its decision's receipt.
        let (number, _) = taken();
        let mut form = vault::logged(c, &payload.0, number, &date);
        stamp(c, op, &mut form);
        let digest =
            log::payload_digest(&form).unwrap_or_else(|e| fail(format!("cella: payload: {e}")));
        let registered = judge(c, role, op, &form, &after);
        // The effect's state, written after its call's verdict in the
        // effect's own savepoint, is its own.
        CHANGED.with(|c| {
            c.borrow_mut()
                .iter_mut()
                .filter(|c| c.item.is_none() && c.sub == sub)
                .for_each(|c| c.claimed = true)
        });
        EFFECTS.with(|e| e.borrow_mut().push(sub));
        let key = signer(c, n);
        let basis = Basis::Cause {
            n: cause,
            hash,
            settled: true,
        };
        let actor = &open.actor;
        let hash = append(
            c,
            Appended {
                n,
                prev,
                op,
                actor,
                date: &date,
                digest,
                form,
                basis,
                registered: &registered,
                key,
            },
        );
        wrote(
            c,
            Written {
                n,
                op: op.into(),
                hash,
                cause: Some(cause),
                settled: true,
                depth,
            },
        );
        n
    })
}

/// Records an effect forgone: one its guards refused, after its savepoint
/// rolled back, or one forgone with a required effect refused. An entry
/// citing `cause`, an entry this transaction appended, settled or forgone,
/// its logged payload the reason, and no guard.
pub fn forgo(op: &str, cause: i64, reason: &str) -> i64 {
    let at = || format!("{op} refused by the notary, before it was forgone");
    let open = begun().unwrap_or_else(|| {
        refuse(
            format!(
                "{op} follows no write: an effect is forgone in the transaction of its decision"
            ),
            at(),
        )
    });
    if reason.trim().is_empty() {
        refuse(
            format!(
                "{op} is forgone with no reason: a forgone effect says why, and what would let it settle"
            ),
            at(),
        );
    }
    let date = iso(verdict_date());
    Spi::connect_mut(|c| {
        let (last, prev) = lock_head(c);
        let n = last + 1;
        let (hash, depth) = cited(op, cause, false, &at());
        let form = json!({ "reason": reason });
        let digest =
            log::payload_digest(&form).unwrap_or_else(|e| fail(format!("cella: payload: {e}")));
        let key = signer(c, n);
        let basis = Basis::Cause {
            n: cause,
            hash,
            settled: false,
        };
        let actor = &open.actor;
        let hash = append(
            c,
            Appended {
                n,
                prev,
                op,
                actor,
                date: &date,
                digest,
                form,
                basis,
                registered: &[],
                key,
            },
        );
        wrote(
            c,
            Written {
                n,
                op: op.into(),
                hash,
                cause: Some(cause),
                settled: false,
                depth,
            },
        );
        n
    })
}

/// Opens an import: after `BEGIN`, before its state. `cella.open_import`
/// opens the batch the key's mandate covers and retires the key; the
/// transaction then may write the registered state tables of the slices
/// the batch writes, and none other, and commits only with the batch
/// `submit_import` appends. Returns the import's id.
pub fn begin_import(key: &[u8], source: &str, slices: &[String]) -> i64 {
    let at_begin = || "the import refused at begin, before its state".to_string();
    let Ok(device) = <[u8; 32]>::try_from(key) else {
        refuse(
            "an import names its key, the public half of an Ed25519 key, 32 bytes",
            at_begin(),
        );
    };
    if let Some(open) = begun() {
        refuse(
            format!(
                "an import is begun in a transaction that opened {} already: one write, one transaction",
                open.op
            ),
            at_begin(),
        );
    }
    let (id, actor, source, slices) = Spi::connect_mut(|c| {
        let id = first::<i64>(spi(c.update(
            "SELECT cella.open_import($1, $2, $3)",
            Some(1),
            &[key.to_vec().into(), source.into(), slices.to_vec().into()],
        )))
        .unwrap_or_else(|| fail("cella: open_import opened no import"));
        let row = spi(c.select(
            "SELECT actor, source, slices FROM cella.import WHERE id = $1",
            Some(1),
            &[id.into()],
        ));
        if row.is_empty() {
            fail(format!("cella: import {id} is not in cella.import"));
        }
        let row = row.first();
        (
            id,
            spi(row.get::<String>(1)).unwrap_or_default(),
            spi(row.get::<String>(2)).unwrap_or_default(),
            spi(row.get::<Vec<String>>(3)).unwrap_or_default(),
        )
    });
    let write = Context {
        op: IMPORTING.into(),
        actor,
        device: Some(device.to_vec()),
        cause: None,
    };
    opened(write, None, false, Some(Import { id, source, slices }));
    id
}

/// One entry of a batch, checked before the head is locked.
struct Imported {
    op: String,
    payload: Value,
    signed: Signed,
    request: [u8; 32],
    effective: String,
}

/// Appends the batch the transaction's import opened, in one go: each
/// entry `{op, payload, signed}`, its request signed by the import key as
/// a device signs a write, its actor the grantee the key acts for, its
/// payload carrying its provenance and restating its request, its op a
/// command of a slice the batch writes. Each is checked for its shape and
/// judged by no guard, and the rows its payload carries are bound to what
/// the transaction wrote ([`bound`]); under one lock of the head, each takes a receipt
/// of its own and an entry naming it, its payload naming its import, its
/// source and its effective date under `import`, its personal values
/// committed to as every write's are. A date an entry claims after today
/// is refused, and a refusal of any entry refuses the batch. Returns each
/// entry's number, in the batch's order.
pub fn submit_import(batch: &JsonB) -> Vec<i64> {
    let at_ingress = || "the batch refused at ingress, before any entry".to_string();
    let Some((open, import, settled)) = importing() else {
        refuse(
            "no import was begun: a batch is appended in the transaction cella.begin_import opens",
            at_ingress(),
        );
    };
    if settled {
        refuse(
            format!(
                "import {}'s batch is appended already: a batch is appended in one go",
                import.id
            ),
            at_ingress(),
        );
    }
    let Some(entries) = batch.0.as_array().filter(|a| !a.is_empty()) else {
        refuse(
            "a batch is an array of one entry or more, each {op, payload, signed}",
            at_ingress(),
        );
    };
    let device = open
        .device
        .unwrap_or_else(|| fail("cella: an import with no key"));
    let scope = scope();
    let date = iso(verdict_date());
    let mut nonces = std::collections::HashSet::new();
    let checked: Vec<Imported> = entries
        .iter()
        .enumerate()
        .map(|(i, e)| {
            let op = e
                .get("op")
                .and_then(Value::as_str)
                .filter(|op| !op.is_empty())
                .unwrap_or_else(|| refused_entry(i, import.id, "names its op".into()));
            let payload = e
                .get("payload")
                .cloned()
                .unwrap_or_else(|| refused_entry(i, import.id, "carries its payload".into()));
            let slice = op.split(':').next().unwrap_or_default().replace('-', "_");
            if !import.slices.contains(&slice) {
                refused_entry(i, import.id, format!(
                    "{op} is a write of {slice}, not of the slices the batch writes, {}",
                    import.slices.join(", ")
                ));
            }
            let s = e.get("signed").and_then(signed).unwrap_or_else(|| {
                refused_entry(i, import.id, format!(
                    "{op} is not signed: an entry carries its request, device, salt, nonce and sig in hex"
                ))
            });
            if s.device != device {
                refused_entry(i, import.id, format!(
                    "{op} is signed by device {}, not by the import key {}",
                    &hex(&s.device)[..16],
                    &hex(&device)[..16]
                ));
            }
            if !nonces.insert(s.nonce.clone()) {
                refused_entry(i, import.id, format!(
                    "nonce {} is used twice in the batch: a signature counts once",
                    s.nonce
                ));
            }
            if s.named() != Some(Alg::Ed25519) {
                refused_entry(i, import.id, format!(
                    "{op} is signed on algorithm {}, not on the import key's, ed25519",
                    s.alg.as_deref().unwrap_or_default()
                ));
            }
            let request = sign::request_digest(&s.request, &s.salt)
                .unwrap_or_else(|e| refused_entry(i, import.id, format!("the request: {e}")));
            let asked = Request {
                scope: &scope,
                op,
                actor: &open.actor,
                device: &device,
                alg: Alg::Ed25519,
                digest: request,
                nonce: &s.nonce,
            };
            if let Err(e) = asked.verify(&s.sig) {
                refused_entry(i, import.id, format!("{e}: {op} by {}", open.actor));
            }
            if let Err(e) = sign::restates(&s.request, &payload) {
                refused_entry(i, import.id, format!("{e}: {op} by {}", open.actor));
            }
            if let Err(e) = import::provenance(&payload) {
                refused_entry(i, import.id, format!("{op}: {e}"));
            }
            let effective = import::effective(&payload, &date)
                .unwrap_or_else(|e| refused_entry(i, import.id, format!("{op}: {e}")));
            Imported {
                op: op.into(),
                payload,
                signed: s,
                request,
                effective,
            }
        })
        .collect();
    bound(&checked, import.id);
    Spi::connect_mut(|c| {
        let (mut last, mut prev) = lock_head(c);
        let mut appended = Vec::with_capacity(checked.len());
        for (i, e) in checked.into_iter().enumerate() {
            let n = last + 1;
            let registered = spi(c.select(
                "SELECT 1 FROM cella.power WHERE op = $1",
                Some(1),
                &[e.op.clone().into()],
            ));
            if registered.is_empty() {
                refuse(
                    format!(
                        "entry {i} of import {}: {} is no command, since cella.power registers no power for it",
                        import.id, e.op
                    ),
                    format!("the batch refused by the notary after verdict {last}"),
                );
            }
            let (number, time) = spi(Spi::get_two::<i64, String>(
                "SELECT nextval('cella.receipt_seq'),
                        to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')",
            ));
            let number = number.unwrap_or_else(|| fail("cella: no receipt"));
            let mut payload = e.payload;
            payload[import::IMPORT] =
                json!({ "id": import.id, "source": import.source, "effective": e.effective });
            let form = vault::logged(c, &payload, number, &date);
            prev = seal(
                c,
                Sealed {
                    n,
                    prev,
                    op: &e.op,
                    actor: &open.actor,
                    date: &date,
                    number,
                    time: time.unwrap_or_else(|| fail("cella: no receipt time")),
                    s: &e.signed,
                    request: e.request,
                    form,
                    registered: &[],
                },
            );
            last = n;
            appended.push(n);
        }
        appended
    })
}

/// A registered state table, as an import's binding reads it: its name as
/// SQL names it, its columns and the columns of its key, its primary key's
/// or, where it has none, every column.
struct Table {
    sql: String,
    columns: Vec<String>,
    key: Vec<String>,
}

impl Table {
    /// A row's id: its key's values, in its key's order.
    fn id(&self, row: &Value) -> Value {
        Value::Array(
            self.key
                .iter()
                .map(|k| row.get(k).cloned().unwrap_or(Value::Null))
                .collect(),
        )
    }
}

/// An id as a refusal names it: a key of one column by its value.
fn shown(id: &Value) -> String {
    match id.as_array().map(Vec::as_slice) {
        Some([Value::String(s)]) => s.clone(),
        Some([v]) => v.to_string(),
        _ => id.to_string(),
    }
}

/// The registered state table `name`, `<schema>.<table>`, or none.
fn described(c: &SpiClient<'_>, name: &str) -> Option<Table> {
    let (schema, tab) = name.split_once('.')?;
    let rows = spi(c.select(
        "SELECT c.oid::regclass::text,
                ARRAY(SELECT a.attname::text FROM pg_attribute a
                      WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum),
                ARRAY(SELECT a.attname::text FROM pg_index i
                      CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(n, o)
                      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.n
                      WHERE i.indrelid = c.oid AND i.indisprimary ORDER BY k.o)
         FROM cella.state s
         JOIN pg_namespace n ON n.nspname = s.schema
         JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = s.tab
         WHERE s.schema = $1 AND s.tab = $2",
        Some(1),
        &[schema.into(), tab.into()],
    ));
    if rows.is_empty() {
        return None;
    }
    let row = rows.first();
    let columns: Vec<String> = spi(row.get(2)).unwrap_or_default();
    let key: Vec<String> = spi(row.get(3)).unwrap_or_default();
    Some(Table {
        sql: spi(row.get(1)).unwrap_or_default(),
        key: if key.is_empty() { columns.clone() } else { key },
        columns,
    })
}

/// A row of `table` as its columns' types read it, so a value the batch
/// carries and the one the transaction wrote compare as Postgres holds
/// them: every column by its name, one its JSON does not name null.
fn normalized(c: &SpiClient<'_>, table: &Table, row: &Value) -> Value {
    spi(c.select(
        &format!(
            "SELECT to_jsonb(jsonb_populate_record(NULL::{}, $1))",
            table.sql
        ),
        Some(1),
        &[JsonB(row.clone()).into()],
    ))
    .first()
    .get_one::<JsonB>()
    .ok()
    .flatten()
    .map(|j| j.0)
    .unwrap_or_else(|| fail(format!("cella: a row of {} is unreadable", table.sql)))
}

/// Binds import `id`'s batch to what its transaction wrote, before any of
/// it is appended: every row the transaction wrote is carried, column for
/// column, by the entry that writes it, under `writes`
/// ([`import::writes`]), and every row an entry carries the transaction
/// wrote so. It refuses the batch whole, naming the entry and the row, on
/// a row no entry carries, a row an entry carries that the transaction did
/// not write or wrote otherwise, an id two entries carry, a row the scope
/// held before the batch changed or any row deleted, since an import
/// brings rows in; and a reference by a key Postgres defers to a record
/// neither the scope nor the batch holds, as Postgres holds every other
/// key at its statement. No import key can leave state its signed entries
/// do not say.
fn bound(entries: &[Imported], id: i64) {
    let at = || "the batch refused at ingress, before any entry".to_string();
    let changed: Vec<(String, Change)> = IMPORTED.with(|w| {
        w.borrow()
            .iter()
            .map(|(t, c, _)| (t.clone(), c.clone()))
            .collect()
    });
    Spi::connect(|c| {
        let mut tables: Vec<(String, Table)> = Vec::new();
        let table = |tables: &mut Vec<(String, Table)>, name: &str| -> Option<usize> {
            if let Some(at) = tables.iter().position(|(n, _)| n == name) {
                return Some(at);
            }
            tables.push((name.to_string(), described(c, name)?));
            Some(tables.len() - 1)
        };
        // What the transaction wrote, row by row, as it stands now.
        let mut written: Vec<(usize, Value, Value)> = Vec::new();
        for (name, change) in changed {
            let t = table(&mut tables, &name)
                .unwrap_or_else(|| fail(format!("cella: {name} is no registered state table")));
            let id_of = |row: &Value| tables[t].1.id(row);
            match change {
                Change::Insert(row) => written.push((t, id_of(&row), row)),
                Change::Update(old, new) => {
                    let was = id_of(&old);
                    let Some(w) = written.iter().position(|(n, k, _)| *n == t && *k == was) else {
                        refuse(
                            format!(
                                "import {id} changed the row of {name} {}, which the scope held before its batch: an import writes only the rows it brings in",
                                shown(&was)
                            ),
                            at(),
                        );
                    };
                    written[w] = (t, id_of(&new), new);
                }
                Change::Delete(old) => refuse(
                    format!(
                        "import {id} deleted the row of {name} {}: an import brings rows in and deletes none",
                        shown(&id_of(&old))
                    ),
                    at(),
                ),
                Change::Truncate => refuse(
                    format!(
                        "import {id} truncated {name}: an import brings rows in and deletes none"
                    ),
                    at(),
                ),
            }
        }
        // What the batch's entries carry, row by row.
        let mut carried: Vec<(usize, usize, Value, Value)> = Vec::new();
        for (i, e) in entries.iter().enumerate() {
            let op = &e.op;
            let rows = import::writes(&e.payload)
                .unwrap_or_else(|err| refused_entry(i, id, format!("{op}: {err}")));
            for (name, row) in rows {
                let t = table(&mut tables, &name).unwrap_or_else(|| {
                    refused_entry(
                        i,
                        id,
                        format!("{op} carries a row of {name}, which is no state table"),
                    )
                });
                let shape = &tables[t].1;
                let named = shown(&shape.id(&Value::Object(row.clone())));
                if let Some(col) = shape.columns.iter().find(|col| !row.contains_key(*col)) {
                    refused_entry(
                        i,
                        id,
                        format!(
                            "{op} carries the row of {name} {named} without its {col}: an entry carries every column of each row it writes"
                        ),
                    );
                }
                if let Some(col) = row.keys().find(|k| !shape.columns.contains(k)) {
                    refused_entry(
                        i,
                        id,
                        format!(
                            "{op} carries the row of {name} {named} with {col}, which {name} has no column for"
                        ),
                    );
                }
                let row = normalized(c, shape, &Value::Object(row));
                let key = shape.id(&row);
                if let Some((j, ..)) = carried.iter().find(|(_, n, k, _)| *n == t && *k == key) {
                    refused_entry(
                        i,
                        id,
                        format!(
                            "{op} carries the row of {name} {}, which entry {j} carries already: an id is written once",
                            shown(&key)
                        ),
                    );
                }
                carried.push((i, t, key, row));
            }
        }
        let written: Vec<(usize, Value, Value)> = written
            .into_iter()
            .map(|(t, k, row)| {
                let row = normalized(c, &tables[t].1, &row);
                (t, k, row)
            })
            .collect();
        for (t, key, row) in &written {
            let name = &tables[*t].0;
            match carried.iter().find(|(_, n, k, _)| n == t && k == key) {
                None => refuse(
                    format!(
                        "import {id} wrote the row of {name} {}, which no entry of its batch carries: an entry carries every row it writes, under writes",
                        shown(key)
                    ),
                    at(),
                ),
                Some((i, _, _, said)) if said != row => {
                    let col = tables[*t]
                        .1
                        .columns
                        .iter()
                        .find(|col| said.get(*col) != row.get(*col))
                        .cloned()
                        .unwrap_or_default();
                    let value = |r: &Value| r.get(&col).cloned().unwrap_or(Value::Null);
                    refused_entry(
                        *i,
                        id,
                        format!(
                            "{} carries the row of {name} {} with {col} {}, but the transaction wrote {}",
                            entries[*i].op,
                            shown(key),
                            value(said),
                            value(row)
                        ),
                    );
                }
                Some(_) => {}
            }
        }
        for (i, t, key, _) in &carried {
            if !written.iter().any(|(n, k, _)| n == t && k == key) {
                refused_entry(
                    *i,
                    id,
                    format!(
                        "{} carries the row of {} {}, which the transaction did not write",
                        entries[*i].op,
                        tables[*t].0,
                        shown(key)
                    ),
                );
            }
        }
        for (t, key, row) in &written {
            let deferred = spi(c.select(
                "SELECT k.confrelid::regclass::text, fn.nspname || '.' || fc.relname,
                        ARRAY(SELECT a.attname::text FROM unnest(k.conkey) WITH ORDINALITY x(n, o)
                              JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = x.n ORDER BY x.o),
                        ARRAY(SELECT a.attname::text FROM unnest(k.confkey) WITH ORDINALITY x(n, o)
                              JOIN pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = x.n ORDER BY x.o)
                 FROM pg_constraint k
                 JOIN pg_class fc ON fc.oid = k.confrelid
                 JOIN pg_namespace fn ON fn.oid = fc.relnamespace
                 WHERE k.conrelid = $1::regclass AND k.contype = 'f' AND k.condeferrable
                 ORDER BY k.conname",
                None,
                &[tables[*t].1.sql.clone().into()],
            ));
            for k in deferred {
                let target: String = spi(k.get(1)).unwrap_or_default();
                let named: String = spi(k.get(2)).unwrap_or_default();
                let from: Vec<String> = spi(k.get(3)).unwrap_or_default();
                let to: Vec<String> = spi(k.get(4)).unwrap_or_default();
                let wants: Vec<Value> = from
                    .iter()
                    .map(|f| row.get(f).cloned().unwrap_or(Value::Null))
                    .collect();
                if wants.iter().any(Value::is_null) {
                    continue;
                }
                let want: serde_json::Map<String, Value> =
                    to.iter().cloned().zip(wants.iter().cloned()).collect();
                let brought = written.iter().any(|(n, _, r)| {
                    tables[*n].0 == named && want.iter().all(|(col, v)| r.get(col) == Some(v))
                });
                let held = brought
                    || spi(c.select(
                        &format!("SELECT EXISTS (SELECT FROM {target} f WHERE to_jsonb(f) @> $1)"),
                        Some(1),
                        &[JsonB(Value::Object(want.clone())).into()],
                    ))
                    .first()
                    .get_one::<bool>()
                    .ok()
                    .flatten()
                        == Some(true);
                if !held {
                    let i = carried
                        .iter()
                        .find(|(_, n, k, _)| n == t && k == key)
                        .map(|(i, ..)| *i)
                        .unwrap_or_default();
                    refused_entry(
                        i,
                        id,
                        format!(
                            "{} carries the row of {} {}, which refers to {named} {}, a record neither the scope nor the batch holds",
                            entries[i].op,
                            tables[*t].0,
                            shown(key),
                            shown(&Value::Array(wants))
                        ),
                    );
                }
            }
        }
    });
}

/// Whether `request` is what receipt `n`'s member signed: its digest,
/// salted with the salt the receipt keeps, is the digest the member's
/// signature names. `None` for no such receipt, or one taken before the
/// notary kept salts.
pub fn was_signed(n: i64, request: &Value) -> Option<bool> {
    let (digest, salt) = Spi::connect(|c| {
        let rows = spi(c.select(
            "SELECT request, salt FROM cella.receipt WHERE n = $1",
            Some(1),
            &[n.into()],
        ));
        if rows.is_empty() {
            return (None, None);
        }
        spi(rows.first().get_two::<Vec<u8>, String>())
    });
    let (digest, salt) = (digest?, salt?);
    let asked = sign::request_digest(request, &salt)
        .unwrap_or_else(|e| fail(format!("cella: receipt {n}'s salt: {e}")));
    Some(asked[..] == digest[..])
}

pub(crate) fn listed_guards(v: &Value) -> Option<Vec<Guard>> {
    v.as_array()?
        .iter()
        .map(|r| {
            Some(Guard {
                owner: r.get("owner")?.as_str()?.to_string(),
                function: r.get("function")?.as_str()?.to_string(),
                text: unhex(r.get("text")?.as_str()?)?.try_into().ok()?,
            })
        })
        .collect()
}

/// The keys every signer holds beside its own, as `cella.signer_key`
/// keeps them, which the heads are checked by.
fn signer_keys(c: &SpiClient<'_>) -> Vec<SignerKey> {
    let rows = spi(c.select(
        "SELECT signer, alg, public FROM cella.signer_key ORDER BY signer, alg",
        None,
        &[],
    ));
    rows.map(|row| {
        let (Some(signer), Some(alg), Some(public)) = (
            spi(row.get::<i32>(1)),
            spi(row.get::<String>(2)),
            spi(row.get::<Vec<u8>>(3)),
        ) else {
            fail("cella: a signer's key is unreadable");
        };
        SignerKey {
            signer,
            alg,
            public,
        }
    })
    .collect()
}

/// Every key the notary has signed with, in the order they took office.
fn signers(c: &SpiClient<'_>) -> Vec<Signer> {
    let rows = spi(c.select(
        "SELECT id, public, algorithm, since FROM cella.signer ORDER BY id",
        None,
        &[],
    ));
    rows.map(|row| {
        let (Some(id), Some(public), Some(algorithm), Some(since)) = (
            spi(row.get::<i32>(1)),
            spi(row.get::<Vec<u8>>(2)),
            spi(row.get::<String>(3)),
            spi(row.get::<i64>(4)),
        ) else {
            fail("cella: a signer is unreadable");
        };
        Signer {
            id,
            public,
            algorithm,
            since,
        }
    })
    .collect()
}

/// A signature on a head, as `cella.signed_head` keeps it.
struct Head {
    n: Option<i64>,
    alg: String,
    signer: Option<i32>,
    sig: Vec<u8>,
}

/// How many entries `verify_log` reads at a time. Each page is read in an
/// SPI connection of its own, its rows in a child of SPI's context, which
/// frees what it read before the next, so a verification holds one page
/// and the chain's last write, whatever the log's length.
const PAGE: i64 = 10_000;

pub fn verify_log() -> bool {
    verify_after(0)
}

/// Verifies the log after entry `after`, as it stands here: from entry
/// `after`'s hash, where a checkpoint the fold recorded starts, or from the
/// genesis at 0, every entry and receipt after it, each write's effects,
/// that the head names the last entry, that every receipt keeping an entry
/// after `after` is one a verdict it walked names, and that no receipt
/// anywhere keeps none. What came before `after` is the checkpoint's,
/// which it trusts and never reads; `after` is the end of a write, since a
/// write is checked whole.
pub fn verify_after(after: i64) -> bool {
    let scope = scope();
    let (signers, keys, follows, start) = Spi::connect(|c| {
        let start = if after == 0 {
            Some(log::GENESIS.to_vec())
        } else {
            let rows = spi(c.select(
                "SELECT hash FROM cella.log WHERE n = $1",
                Some(1),
                &[after.into()],
            ));
            if rows.is_empty() {
                None
            } else {
                spi(rows.first().get_one::<Vec<u8>>())
            }
        };
        (signers(c), signer_keys(c), follows(c), start)
    });
    let Some(mut last) = start else {
        warning!("cella: the log holds no entry {after} to verify after");
        return false;
    };
    let mut chain = match Chain::new(&signers) {
        Ok(chain) => chain.following(follows).holding(keys),
        Err(e) => {
            warning!("cella: the signers are out of order: {e}");
            return false;
        }
    };
    if after > 0 {
        let Ok(prev) = <[u8; 32]>::try_from(last.as_slice()) else {
            warning!("cella: entry {after}'s hash is unreadable");
            return false;
        };
        chain = match chain.after(after, prev) {
            Ok(chain) => chain,
            Err(e) => {
                warning!("cella: entry {after} has no entry after it to verify: {e}");
                return false;
            }
        };
    }
    let mut at = after;
    let mut decisions = 0;
    loop {
        let read = Spi::connect(|c| {
            let rows = spi(c.select(
                "SELECT l.n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD'), l.payload, l.guards, l.prev, l.hash, l.sig, l.receipt,
                        r.op, r.actor, r.device, r.nonce, r.request, r.signature, r.payload, r.at, r.hash, r.sig, l.form,
                        l.key, r.key, l.cause, l.cause_hash, l.settled, r.entry, r.alg
                 FROM cella.log l LEFT JOIN cella.receipt r ON r.n = l.receipt
                 WHERE l.n > $1
                 ORDER BY l.n
                 LIMIT $2",
                None,
                &[at.into(), PAGE.into()],
            ));
            // The signed heads at the page's entries, which run on from `at`
            // with no gap, each checked once the walk reaches its entry.
            let heads = spi(c.select(
                "SELECT n, alg, key, sig FROM cella.signed_head WHERE n > $1 AND n <= $1 + $2 ORDER BY n, alg",
                None,
                &[at.into(), PAGE.into()],
            ));
            // pgrx copies each value a row gives into the parent of the
            // context it is read in. Read in SPI's own, that parent is the
            // transaction's, which keeps every page's values until the call
            // ends; read in a child of SPI's, it is SPI's, which frees them
            // with the page.
            let mut page = PgMemoryContexts::new("cella verify_log page");
            // SAFETY: the page's context is a child of SPI's, made current
            // until it drops at the end of this closure, on every path out of
            // it, which makes SPI's current again before it frees the page:
            // nothing read in it outlives its row, each value copied into Rust.
            unsafe { page.set_as_current() };
            let heads: Vec<Head> = heads
                .map(|row| Head {
                    n: spi(row.get::<i64>(1)),
                    alg: spi(row.get::<String>(2)).unwrap_or_default(),
                    signer: spi(row.get::<i32>(3)),
                    sig: spi(row.get::<Vec<u8>>(4)).unwrap_or_default(),
                })
                .collect();
            let mut heads = heads.into_iter().peekable();
            let mut count = 0;
            for row in rows {
                count += 1;
                let n = spi(row.get::<i64>(1)).unwrap_or_default();
                let text = |i| spi(row.get::<String>(i)).unwrap_or_default();
                let bytes = |i| spi(row.get::<Vec<u8>>(i)).unwrap_or_default();
                let guards = spi(row.get::<JsonB>(6)).and_then(|j| listed_guards(&j.0));
                // A decision names its receipt; an effect, the entry it follows.
                let receipt = spi(row.get::<i64>(10)).map(|number| {
                    Some(Receipt {
                        n: number,
                        op: spi(row.get::<String>(11))?,
                        actor: spi(row.get::<String>(12))?,
                        device: bytes(13),
                        alg: Alg::named(&spi(row.get::<String>(28))?)?,
                        nonce: spi(row.get::<String>(14))?,
                        request: bytes(15).try_into().ok()?,
                        signature: bytes(16),
                        payload: bytes(17).try_into().ok()?,
                        time: spi(row.get::<String>(18))?,
                    })
                });
                let basis = match &receipt {
                    Some(r) => r.as_ref().and_then(|r| {
                        Some(Basis::Receipt {
                            n: r.n,
                            hash: bytes(19).try_into().ok()?,
                        })
                    }),
                    None => (|| {
                        Some(Basis::Cause {
                            n: spi(row.get::<i64>(24))?,
                            hash: bytes(25).try_into().ok()?,
                            settled: spi(row.get::<bool>(26))?,
                        })
                    })(),
                };
                let (Some(payload), Some(guards), Some(basis)) =
                    (bytes(5).try_into().ok(), guards, basis)
                else {
                    warning!(
                        "cella: log broken at {n}: unreadable entry, or neither a receipt nor a cause"
                    );
                    return None;
                };
                // What the log keeps of the payload, commitments in place of
                // personal values, is what its digest names; erasure deletes
                // what a commitment opens to, never the commitment.
                let form = spi(row.get::<JsonB>(21)).map(|j| j.0);
                if form.and_then(|f| log::payload_digest(&f).ok()) != Some(payload) {
                    warning!(
                        "cella: log broken at {n}: the logged payload does not hash to the entry's digest"
                    );
                    return None;
                }
                let entry = Entry {
                    n,
                    op: text(2),
                    actor: text(3),
                    date: text(4),
                    payload,
                    basis,
                    guards,
                };
                let Some(key) = spi(row.get::<i32>(22)) else {
                    warning!("cella: log broken at {n}: no signer named");
                    return None;
                };
                if let Some(Some(receipt)) = &receipt {
                    let Some(receipt_key) = spi(row.get::<i32>(23)) else {
                        warning!("cella: log broken at {n}: no signer named");
                        return None;
                    };
                    if let Err(b) = chain.check_receipt(
                        &scope,
                        &entry,
                        receipt_key,
                        receipt,
                        &bytes(19),
                        &bytes(20),
                    ) {
                        warning!("cella: log broken at {}: {}", b.n, b.why);
                        return None;
                    }
                    // The receipt keeps the entry that names it, so the
                    // receipts after the checkpoint are found by it alone.
                    let kept = spi(row.get::<i64>(27));
                    if kept != Some(n) {
                        warning!(
                            "cella: log broken at {n}: its receipt {} keeps entry {}, not {n}",
                            receipt.n,
                            kept.map_or_else(|| "none".to_owned(), |k| k.to_string())
                        );
                        return None;
                    }
                    decisions += 1;
                }
                let hash = bytes(8);
                if let Err(b) = chain.check(&entry, key, &bytes(7), &hash, &bytes(9)) {
                    warning!("cella: log broken at {}: {}", b.n, b.why);
                    return None;
                }
                while let Some(Head {
                    alg, signer, sig, ..
                }) = heads.next_if(|h| h.n == Some(n))
                {
                    let Some(signer) = signer else {
                        warning!(
                            "cella: log broken at {n}: its head's {alg} signature names no signer"
                        );
                        return None;
                    };
                    if let Err(b) = chain.check_head(&scope, n, &alg, signer, &sig) {
                        warning!("cella: log broken at {}: {}", b.n, b.why);
                        return None;
                    }
                }
                last = hash;
                at = n;
            }
            if let Some(Head { n, alg, .. }) = heads.next() {
                warning!(
                    "cella: a head's {alg} signature names entry {}, which the walk did not reach",
                    n.map_or_else(|| "none".to_owned(), |n| n.to_string())
                );
                return None;
            }
            Some(count)
        });
        match read {
            None => return false,
            Some(count) if count < PAGE => break,
            Some(_) => {}
        }
    }
    if let Err(b) = chain.finish() {
        warning!("cella: log broken at {}: {}", b.n, b.why);
        return false;
    }
    Spi::connect(|c| {
        // No head row is a log no write has reached yet.
        let head = spi(c.select("SELECT n, hash FROM cella.head", Some(1), &[]));
        let head = if head.is_empty() {
            (Some(0), Some(log::GENESIS.to_vec()))
        } else {
            spi(head.first().get_two::<i64, Vec<u8>>())
        };
        if head != (Some(chain.len()), Some(last)) {
            warning!("cella: the head does not name the log's last entry");
            return false;
        }
        // Every receipt keeping an entry after the checkpoint's is one a
        // verdict this walk checked names, read by the receipts' entry
        // index from `after` up; the log names a receipt once, so their
        // counts agree. A receipt no entry names keeps none, wherever its
        // number falls, and the index of those holds it alone, so neither
        // reads a receipt before the checkpoint.
        let receipts = spi(c.select(
            "SELECT (SELECT count(*) FROM cella.receipt WHERE entry > $1),
                    (SELECT min(n) FROM cella.receipt WHERE entry IS NULL)",
            Some(1),
            &[after.into()],
        ));
        let (kept, unnamed) = spi(receipts.first().get_two::<i64, i64>());
        if let Some(r) = unnamed {
            warning!("cella: receipt {r} names no verdict: no entry names it");
            return false;
        }
        if kept != Some(decisions) {
            warning!(
                "cella: a receipt names no verdict: {} keep an entry after {after}, and the verdicts after it name {decisions}",
                kept.unwrap_or_default()
            );
            return false;
        }
        true
    })
}

/// Which op may follow which as its effect, as `cella.follows` holds it.
fn follows(c: &SpiClient<'_>) -> Vec<Follows> {
    let rows = spi(c.select(
        "SELECT cause, op, required, since FROM cella.follows",
        None,
        &[],
    ));
    rows.map(|row| Follows {
        cause: spi(row.get::<String>(1)).unwrap_or_default(),
        op: spi(row.get::<String>(2)).unwrap_or_default(),
        required: spi(row.get::<bool>(3)) == Some(true),
        since: spi(row.get::<i64>(4)).unwrap_or_default(),
    })
    .collect()
}

/// Refuses a batch for entry `i` of import `id`: a refusal of any entry
/// refuses them all.
/// Refuses a write's or an effect's payload that names an import as an
/// object under `import`, where the notary names an imported entry's
/// batch and its effective date, which a fold and `cella.made` read: only
/// `submit_import` writes it.
fn unimported(op: &str, payload: &Value, at: &str) {
    if payload.get(import::IMPORT).is_some_and(Value::is_object) {
        refuse(
            format!(
                "{op} names an import under {}, where the notary names an imported entry's batch: a write's payload holds no object there",
                import::IMPORT
            ),
            at,
        );
    }
}

fn refused_entry(i: usize, id: i64, why: String) -> ! {
    refuse(
        format!("entry {i} of import {id}: {why}"),
        "the batch refused at ingress, before any entry",
    )
}
