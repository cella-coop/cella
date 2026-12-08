//! Cella's guard primitives, pure and deterministic: no clock, no I/O, no
//! floats, every sum overflow-checked. The `cella` Postgres extension wraps
//! them as SQL; the same crate compiles to WASM for devices and auditors.

#![forbid(unsafe_code)]

pub mod allocate;
pub mod amount;
pub mod digest;
pub mod document;
pub mod head;
pub mod hex;
pub mod import;
pub mod log;
pub mod multiset;
pub mod sign;
pub mod vault;
pub mod vote;

pub use allocate::allocate;
pub use amount::{Amount, Balance, MAX_EXPONENT, decimal, parse_minor};
pub use digest::digest;
pub use vote::{Stance, Tally};

use thiserror::Error;

/// Why a primitive refused its input.
#[derive(Debug, Error, PartialEq, Eq)]
pub enum Error {
    #[error("an amount must be positive, got {0} in minor units")]
    NotPositive(i64),
    #[error("overflow")]
    Overflow,
    #[error(
        "invalid amount {typed:?}: write digits with at most {exponent} decimals after a point, as its currency has"
    )]
    Parse { typed: String, exponent: u8 },
    #[error("a currency has at most 4 minor digits, got {0}")]
    Exponent(u8),
    #[error("unknown stance {0:?}")]
    UnknownStance(String),
    #[error("stance {stance} does not count under {rule}")]
    Misplaced { stance: Stance, rule: &'static str },
    #[error("a member has two stances at receipt {receipt}")]
    Conflict { receipt: i64 },
    #[error("a share of the votes is more than none and at most all of them, got {num}/{den}")]
    Share { num: i64, den: i64 },
    #[error("allocation needs at least one positive weight")]
    NoWeight,
    #[error("a weight must not be negative, got {0}")]
    NegativeWeight(i64),
    #[error("invalid date {0:?}: expected YYYY-MM-DD")]
    Date(String),
    #[error("a payload holds integers only, never floats: {0}")]
    Float(String),
    #[error("invalid key: {0}")]
    Key(String),
    #[error("a signed {0} is empty, holds a control character or is malformed")]
    Field(&'static str),
    #[error("{0}")]
    Signature(&'static str),
    #[error("no canonical form: {0}")]
    Document(String),
    #[error("a personal-data marker {0}")]
    Personal(String),
    #[error("a sealed value does not open under its key and row")]
    Sealed,
    #[error("the payload's {0} is not what the member signed")]
    Restated(String),
    #[error("an imported entry's provenance {0}")]
    Provenance(String),
    #[error("{0}")]
    Appended(String),
    #[error("an imported entry's rows {0}")]
    Writes(String),
}

pub type Result<T> = std::result::Result<T, Error>;
