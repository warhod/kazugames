## 2025-05-05 - In-Memory Membership Check Optimization
**Learning:** In Supabase API routes, performing a separate database query to check user membership before fetching the full list of members is a redundant pattern.
**Action:** Replace the isolated authorization query with an in-memory check (e.g., \`membersList.some(m => m.user_id === user.id)\`) against the already fetched member list to save a database round-trip.
