-- =============================================================================
-- V033 — One-time codes: brute-force protection (backend Phase 02.3, email verification).
--
-- Email verification uses a short numeric code typed into the mobile app. A 6-digit
-- code has only 10^6 values, so each code must die after a few wrong guesses; the
-- counter lives on the token row so it survives restarts and works across instances.
-- Additive only: existing rows get 0 (metadata-only change, no table rewrite).
-- =============================================================================

ALTER TABLE nova.account_tokens
    ADD COLUMN failed_attempts smallint NOT NULL DEFAULT 0,
    ADD CONSTRAINT account_tokens_failed_attempts_ck CHECK (failed_attempts BETWEEN 0 AND 10);

COMMENT ON COLUMN nova.account_tokens.failed_attempts IS
    'Wrong codes entered against this token. The backend stops accepting the token at its limit (5); a new token must be requested.';

-- Rate limiting ("at most N codes per hour") and "latest token of a purpose" lookups.
CREATE INDEX account_tokens_user_purpose_created_idx
    ON nova.account_tokens (user_id, purpose, created_at DESC);

GRANT UPDATE (failed_attempts) ON nova.account_tokens TO nova_app;
