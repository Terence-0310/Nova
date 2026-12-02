-- =============================================================================
-- V032 — Indexes for marketplace finance reports (measured on nova_perf, see performance-report.md).
--   * Ledger by posting time (platform commission report, Q11): range scan + index-only aggregation.
--   * Ledger by store (store revenue/payable, Q09/Q12): covering index replaces seller_ledger_entries_store_idx.
-- Additive only; no data change.
-- =============================================================================
CREATE INDEX seller_ledger_entries_occurred_idx
    ON nova.seller_ledger_entries (occurred_at) INCLUDE (entry_type, signed_amount);
CREATE INDEX seller_ledger_entries_store_cover_idx
    ON nova.seller_ledger_entries (store_id, available_at) INCLUDE (signed_amount, entry_type, occurred_at);
DROP INDEX nova.seller_ledger_entries_store_idx;
