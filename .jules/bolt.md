## 2024-04-29 - Batched lookups with `.in()` on the same table

**Learning:** In Supabase API routes, several sequential single-row reads from one table (for example checking multiple users’ membership in a group) add round-trips. They can be folded into one `select` using `.in('column', […])`, which cuts network and database overhead.

**Action:** When you issue multiple sequential lookups against the same table, replace them with a single batched `select` and a `.in()` filter on the key column. Deduplicate IDs with `Set` when the same user may appear in more than one role (owner, borrower, requester).
