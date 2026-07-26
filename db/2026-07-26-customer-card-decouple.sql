-- Decouple app.customer_card from mpp.card (per review 2026-07-26):
-- customer_card is the customer's own library-card record (library +
-- optional number). No link to mpp.card — the two systems stay separate.
-- Multiple cards per library per customer are allowed (e.g. spouses
-- booking from one account), so no unique(customer_id, library_id).
-- Table is empty; admin-portal app code does not use customer_card.
-- Review before applying.

begin;

-- This mpp.card policy reads customer_card.card_id; dead once decoupled.
drop policy card_customer_read on mpp.card;

alter table app.customer_card drop column card_id;
-- (drops customer_card_card_id_fkey and unique(customer_id, card_id) with it)

-- A customer card always belongs to a library.
alter table app.customer_card alter column library_id set not null;

-- customer_id index already exists (customer_card_customer_idx) — nothing
-- to add. Dropping card_id also auto-drops the two indexes that used it.

commit;
