## 2024-04-24 - Batched sequential group membership checks

**Learning:** In Supabase API routes, multiple sequential row lookup queries on the same table (like checking memberships of multiple users in a group) can be optimized into a single `.in('column', [val1, val2])` query to eliminate network overhead and database round-trips.
**Action:** Look for sequential queries requesting single rows from the same table and replace them with batched `select` calls combined with a `.in()` filter.

## 2026-05-06 - Parallelizing Authorization and Data Fetching

**Learning:** Next.js and Supabase routes often contain sequential database queries, including standalone authorization checks that verify membership by requesting a single row. This leads to compounding network latency.
**Action:** Optimize these routes by combining the authorization check into the primary data fetch. For instance, fetch the entire group of members and perform an in-memory `.some()` check, parallelizing the group data fetch alongside it. This drastically reduces round-trips from 5 queries down to 2 parallel batches.
## 2024-05-06 - Avoid Check-Then-Insert Anti-Pattern

**Learning:** In Supabase API routes, running a `SELECT` query to check for existence before an `INSERT` adds unnecessary database round-trips.
**Action:** Attempt the `INSERT` directly and handle the Postgres unique constraint violation error (code `23505`) to reduce database round-trips.
