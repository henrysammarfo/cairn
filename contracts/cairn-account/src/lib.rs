#![no_std]
#![allow(clippy::too_many_arguments)]

pub const SCHEMA_VERSION: u32 = 1;

include!("contract.rs");

#[cfg(test)]
mod test;
