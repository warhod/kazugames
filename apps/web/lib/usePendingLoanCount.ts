"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { DbGameLoan } from "@/lib/database.types";

export function countPendingForUser(loans: DbGameLoan[], userId: string): number {
  return loans.filter((loan) => {
    if (loan.status !== "requested") return false;
    const requesterId = loan.requested_by_id ?? loan.borrower_id;
    const requesteeId =
      requesterId === loan.owner_id ? loan.borrower_id : loan.owner_id;
    return requesteeId === userId;
  }).length;
}

export function usePendingLoanCount(): number {
  const [count, setCount] = useState(0);
  const userIdRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const userId = userIdRef.current;
    if (!userId) return;
    try {
      const res = await fetch("/api/loans");
      if (!res.ok) return;
      const loans: DbGameLoan[] = await res.json();
      setCount(countPendingForUser(loans, userId));
    } catch {
      // silent — badge stays at last known value
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();

    // Bootstrap once with current auth state.
    supabase.auth.getUser().then(({ data: { user } }) => {
      userIdRef.current = user?.id ?? null;
      if (user) void refresh();
    });

    // Keep in sync with auth changes (sign-in/sign-out).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      userIdRef.current = session?.user?.id ?? null;
      if (session?.user) {
        void refresh();
      } else {
        setCount(0);
      }
    });

    // Refresh when user returns to the tab.
    const onFocus = () => {
      if (userIdRef.current) void refresh();
    };
    window.addEventListener("focus", onFocus);

    // Poll every 60 s.
    const interval = setInterval(() => {
      if (userIdRef.current) void refresh();
    }, 60_000);

    // Immediate refresh after any loan request is fired from this session.
    const onLoanRequested = () => {
      if (userIdRef.current) void refresh();
    };
    window.addEventListener("kazu:loan-requested", onLoanRequested);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener("focus", onFocus);
      clearInterval(interval);
      window.removeEventListener("kazu:loan-requested", onLoanRequested);
    };
  }, [refresh]);

  return count;
}
