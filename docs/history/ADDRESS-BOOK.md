# Member address book

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

The member website supports pickup/recipient saved addresses, create/edit/delete, location confirmation, contact details, notes/default metadata and post-booking address saves. This continuation completes search and saved-result recovery without changing the shared API or navigation layout.

Search filters the selected category using label, formatted location, contact name/number and notes, case-insensitively. Clear search restores the category list. A no-match result is distinct from having no saved addresses. Saving a category change selects its destination category so the saved record remains visible; success focuses the Saved addresses heading.

After a transport, unreadable or server-error response, create/edit forms stay locked and offer Check saved result. This sends only an owned-address GET. Edit recovery requires the same ID and all submitted fields to match. Creation first reads existing IDs; recovery requires exactly one matching new ID. A pre-existing matching address or multiple possible new matches cannot falsely confirm the save. A failed pre-save read prevents the POST and leaves the form usable. Post-booking address saving follows the same behavior and never alters the already-confirmed booking.

An uncertain DELETE disables its repeat button and offers the same read-only check. Absence of the target ID confirms deletion and preserves other addresses; a still-present record or failed check keeps the outcome unconfirmed. Ordinary explicit API rejections retain the existing retry behavior. During each check, a synchronous lock prevents overlap and pending deletion cannot be dismissed with Escape.

No request is automatically replayed. Recovery state is local to the mounted form, not persisted in browser storage. Leaving/reloading may discard it; matching observed state does not provide backend idempotency or prove which client wrote it. Shared-device/Maps and live persistence acceptance remain separate. No customer records were mutated during this continuation.

Verification: four matching/identity unit regressions plus desktop/mobile search, successful edit recovery, mismatched/read-failure recovery, delete recovery, category-change visibility and post-booking creation recovery. See IMPLEMENTATION-STATUS.md for final counts. Desktop/phone screenshots inspected under test-results (ignored fixture evidence).

Final verification: lint/typecheck/production build, 164 unit tests and all 180 desktop/mobile browser tests PASS. Preview refreshed at localhost:3001 with rollout flags disabled. No Docker or shared mutations.
