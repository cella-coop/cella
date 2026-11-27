//! Money in minor units, the smallest unit of a currency: cents of a euro,
//! whole krónur of Iceland's ISK. An `Amount` is what moves and is always
//! positive; a `Balance` is what is left and may be negative. Neither knows
//! its currency, which its document carries; parsing and printing a
//! decimal take the currency's exponent, its number of minor digits, as
//! ISO 4217 gives it: 2 for EUR, 0 for ISK, 3 for KWD.

use crate::{Error, Result};
use std::fmt;

/// The largest exponent a currency has; ISO 4217 has none above 4.
pub const MAX_EXPONENT: u8 = 4;

#[derive(Copy, Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Amount(i64);

#[derive(Copy, Clone, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Balance(i64);

impl Amount {
    pub fn new(minor: i64) -> Result<Self> {
        if minor <= 0 {
            return Err(Error::NotPositive(minor));
        }
        Ok(Self(minor))
    }

    #[must_use]
    pub fn minor(self) -> i64 {
        self.0
    }

    pub fn checked_add(self, other: Self) -> Result<Self> {
        self.0.checked_add(other.0).map(Self).ok_or(Error::Overflow)
    }

    /// A decimal in a currency of `exponent` minor digits, `12.50` at 2.
    pub fn parse(s: &str, exponent: u8) -> Result<Self> {
        Self::new(parse_minor(s, exponent)?)
    }

    /// Its decimal in a currency of `exponent` minor digits.
    pub fn decimal(self, exponent: u8) -> Result<String> {
        decimal(self.0, exponent)
    }
}

impl Balance {
    #[must_use]
    pub fn new(minor: i64) -> Self {
        Self(minor)
    }

    #[must_use]
    pub fn minor(self) -> i64 {
        self.0
    }

    pub fn credit(self, a: Amount) -> Result<Self> {
        self.0.checked_add(a.0).map(Self).ok_or(Error::Overflow)
    }

    pub fn debit(self, a: Amount) -> Result<Self> {
        self.0.checked_sub(a.0).map(Self).ok_or(Error::Overflow)
    }

    /// Its decimal in a currency of `exponent` minor digits.
    pub fn decimal(self, exponent: u8) -> Result<String> {
        decimal(self.0, exponent)
    }
}

fn exponent_of(exponent: u8) -> Result<u32> {
    if exponent > MAX_EXPONENT {
        return Err(Error::Exponent(exponent));
    }
    Ok(u32::from(exponent))
}

/// A decimal string in minor units, signed: `-12.5` at exponent 2 is
/// `-1250`, `5000` at 0 is `5000`. A string, never a float, so no amount
/// is rounded: more decimals than the exponent are refused, as are a
/// point with no digit after it and anything but ASCII digits.
pub fn parse_minor(s: &str, exponent: u8) -> Result<i64> {
    let e = exponent_of(exponent)?;
    let bad = || Error::Parse {
        typed: s.to_string(),
        exponent,
    };
    let t = s.trim();
    let (neg, t) = match t.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, t),
    };
    let (whole, frac) = match t.split_once('.') {
        Some((_, "")) => return Err(bad()),
        Some((w, f)) => (w, f),
        None => (t, ""),
    };
    let digits = whole
        .bytes()
        .chain(frac.bytes())
        .all(|b| b.is_ascii_digit());
    if whole.is_empty() || frac.len() > e as usize || !digits {
        return Err(bad());
    }
    let frac = if e == 0 {
        0
    } else {
        format!("{frac:0<width$}", width = e as usize)
            .parse::<i64>()
            .map_err(|_| bad())?
    };
    let minor = whole
        .parse::<i64>()
        .ok()
        .and_then(|w| w.checked_mul(10i64.pow(e)))
        .and_then(|w| w.checked_add(frac))
        .ok_or_else(bad)?;
    Ok(if neg { -minor } else { minor })
}

/// Minor units as a decimal string of `exponent` minor digits: `1250` at
/// 2 is `12.50`, at 0 `1250`.
pub fn decimal(minor: i64, exponent: u8) -> Result<String> {
    let e = exponent_of(exponent)?;
    let sign = if minor < 0 { "-" } else { "" };
    let abs = minor.unsigned_abs();
    if e == 0 {
        return Ok(format!("{sign}{abs}"));
    }
    let unit = 10u64.pow(e);
    Ok(format!(
        "{sign}{}.{:0width$}",
        abs / unit,
        abs % unit,
        width = e as usize
    ))
}

/// An amount's text is its minor units, as its SQL type's is: the currency
/// that would place a decimal point is its document's.
impl fmt::Display for Amount {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl fmt::Display for Balance {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn positive_only() {
        assert_eq!(Amount::new(0), Err(Error::NotPositive(0)));
        assert_eq!(Amount::new(-5), Err(Error::NotPositive(-5)));
        assert_eq!(Amount::new(1).unwrap().minor(), 1);
    }

    #[test]
    fn parses_and_prints_by_exponent() {
        assert_eq!(Amount::parse("12.5", 2).unwrap().minor(), 1250);
        assert_eq!(
            Amount::parse("61400", 2).unwrap().decimal(2).unwrap(),
            "61400.00"
        );
        assert_eq!(Amount::parse("61400", 2).unwrap().to_string(), "6140000");
        assert!(Amount::parse("1.234", 2).is_err());
        assert!(Amount::parse("abc", 2).is_err());
        assert!(Amount::parse("1.", 2).is_err());
        assert!(Amount::parse("1e3", 2).is_err());
        assert_eq!(Amount::parse("-3", 2), Err(Error::NotPositive(-300)));
    }

    // Iceland's krona has no minor digits: a whole number is its minor
    // units, and a decimal is refused, never rounded.
    #[test]
    fn a_zero_exponent_currency() {
        assert_eq!(Amount::parse("5000", 0).unwrap().minor(), 5000);
        assert!(Amount::parse("5000.5", 0).is_err());
        assert!(Amount::parse("5000.", 0).is_err());
        assert_eq!(Amount::new(5000).unwrap().decimal(0).unwrap(), "5000");
    }

    #[test]
    fn a_three_digit_currency() {
        assert_eq!(parse_minor("1.234", 3).unwrap(), 1234);
        assert_eq!(parse_minor("-0.5", 3).unwrap(), -500);
        assert_eq!(decimal(1234, 3).unwrap(), "1.234");
        assert_eq!(decimal(-5, 3).unwrap(), "-0.005");
        assert!(parse_minor("1.2345", 3).is_err());
    }

    #[test]
    fn an_exponent_past_iso_is_refused() {
        assert_eq!(parse_minor("1", 5), Err(Error::Exponent(5)));
        assert_eq!(decimal(1, 9), Err(Error::Exponent(9)));
    }

    #[test]
    fn overflow_is_an_error() {
        let max = Amount::new(i64::MAX).unwrap();
        assert_eq!(
            max.checked_add(Amount::new(1).unwrap()),
            Err(Error::Overflow)
        );
        assert_eq!(
            Balance::new(i64::MIN).debit(Amount::new(1).unwrap()),
            Err(Error::Overflow)
        );
        assert!(parse_minor("92233720368547758.08", 2).is_err());
    }

    #[test]
    fn balances_go_negative() {
        let b = Balance::default()
            .debit(Amount::new(4205).unwrap())
            .unwrap();
        assert_eq!(b.decimal(2).unwrap(), "-42.05");
        assert_eq!(b.to_string(), "-4205");
    }
}
