## 2024-04-24 - Batched sequential group membership checks

**Learning:** In Supabase API routes, multiple sequential row lookup queries on the same table (like checking memberships of multiple users in a group) can be optimized into a single `.in('column', [val1, val2])` query to eliminate network overhead and database round-trips.
**Action:** Look for sequential queries requesting single rows from the same table and replace them with batched `select` calls combined with a `.in()` filter.

## 2026-05-06 - Parallelizing Authorization and Data Fetching

**Learning:** Next.js and Supabase routes often contain sequential database queries, including standalone authorization checks that verify membership by requesting a single row. This leads to compounding network latency.
**Action:** Optimize these routes by combining the authorization check into the primary data fetch. For instance, fetch the entire group of members and perform an in-memory `.some()` check, parallelizing the group data fetch alongside it. This drastically reduces round-trips from 5 queries down to 2 parallel batches.

## 2024-05-18 - Never Parallelize Authorization Checks with Data Queries
**Learning:** In my initial attempt to optimize \`apps/web/app/api/loans/route.ts\`, I grouped the group membership check (\`group_members\`) into the same \`Promise.all()\` block as the business data queries (\`user_games\` and \`game_loans\`). The code review correctly pointed out this is a security anti-pattern. Fetching data and executing logic concurrently with an authorization check violates the "fail-fast" principle and executes unnecessary load (a potential DoS vector) for unauthorized requests.
**Action:** When parallelizing independent queries, always ensure that authorization queries (like membership checks or ownership verification) remain sequential and block execution before any subsequent business logic or data fetching occurs. Only independent data operations following a successful authorization should be batched via \`Promise.all()\`.
