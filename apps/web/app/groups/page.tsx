'use client';

import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import type { DbGroup, DbGameLoan, DbGroupMemberView, DbLendableGameRow } from '@/lib/database.types';
import { looksLikeGroupUuid, parseGroupInviteFromLocation } from '@/lib/group-invite';
import { createClient } from '@/lib/supabase/client';
import { buildLoanShareText, type LoanShareInfo } from '@/lib/loan-share';
import GroupPanel from '@/components/GroupPanel';

type GroupDetail = DbGroup & {
  members: DbGroupMemberView[];
  lendable_games: DbLendableGameRow[];
};

type Tab = 'my-groups' | 'join';

export default function GroupsPage() {
  const [tab, setTab] = useState<Tab>('my-groups');
  const [inviteOnlyFlow, setInviteOnlyFlow] = useState(false);
  const [groups, setGroups] = useState<DbGroup[]>([]);
  const [groupDetails, setGroupDetails] = useState<Record<string, GroupDetail>>({});
  const [loans, setLoans] = useState<DbGameLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | undefined>();

  // Create group state
  const [newGroupName, setNewGroupName] = useState('');
  const [creating, setCreating] = useState(false);

  // Join group state
  const [joinGroupId, setJoinGroupId] = useState('');
  const [joinInviteCode, setJoinInviteCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [redirectingToLogin, setRedirectingToLogin] = useState<
    false | 'invite' | 'signin'
  >(false);

  // Share prompt shown after a loan request is created
  const [loanShareInfo, setLoanShareInfo] = useState<LoanShareInfo | null>(null);
  const [loanShareCopied, setLoanShareCopied] = useState(false);

  const joinGroupWithInvite = useCallback(
    async (rawGroupId: string, rawInviteCode: string) => {
      const trimmedId = rawGroupId.trim();
      const trimmedInvite = rawInviteCode.trim();
      const res = looksLikeGroupUuid(trimmedId)
        ? await fetch(`/api/groups/${trimmedId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ invite_code: trimmedInvite }),
          })
        : await fetch('/api/groups/join-by-slug', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              join_slug: trimmedId.toLowerCase(),
              invite_code: trimmedInvite,
            }),
          });

      if (res.ok) {
        return { ok: true as const, status: res.status, message: null };
      }
      let message = 'Failed to join group';
      try {
        const err = await res.json();
        if (typeof err?.error === 'string' && err.error.trim().length > 0) {
          message = err.error;
        }
      } catch {
        // Keep fallback message when body is not JSON.
      }
      return { ok: false as const, status: res.status, message };
    },
    [],
  );

  const fetchGroups = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);

      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUserId(user?.id);

      const [groupsRes, loansRes] = await Promise.all([
        fetch('/api/groups'),
        fetch('/api/loans'),
      ]);

      if (groupsRes.status === 401) {
        setError('Sign in to manage your groups.');
        if (!silent) setLoading(false);
        return;
      }

      if (!groupsRes.ok) {
        const err = await groupsRes.json();
        throw new Error(err.error || 'Failed to load groups');
      }

      const groupsData: DbGroup[] = await groupsRes.json();
      setGroups(groupsData);

      if (loansRes.ok) {
        const loansData: DbGameLoan[] = await loansRes.json();
        setLoans(loansData);
      }

      const details: Record<string, GroupDetail> = {};
      await Promise.all(
        groupsData.map(async (g) => {
          const res = await fetch(`/api/groups/${g.id}`);
          if (res.ok) {
            details[g.id] = await res.json();
          }
        }),
      );
      setGroupDetails(details);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const { join, invite, hasInviteDeepLink } = parseGroupInviteFromLocation(window.location);
      setInviteOnlyFlow(hasInviteDeepLink);

      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (cancelled) return;

      if (!user) {
        setRedirectingToLogin(hasInviteDeepLink ? 'invite' : 'signin');
        const nextPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        const qs = new URLSearchParams();
        qs.set('next', nextPath);
        if (hasInviteDeepLink) qs.set('mode', 'signup');
        window.location.assign(`/login?${qs.toString()}`);
        return;
      }

      if (join) setJoinGroupId(join);
      if (invite) setJoinInviteCode(invite);

      if (hasInviteDeepLink && join && invite) {
        setJoining(true);
        const joinAttempt = await joinGroupWithInvite(join, invite);
        if (cancelled) return;
        setJoining(false);

        if (joinAttempt.ok || joinAttempt.status === 409) {
          setJoinGroupId('');
          setJoinInviteCode('');
          setTab('my-groups');
          window.history.replaceState(null, '', '/groups');
          await fetchGroups();
          return;
        }

        setTab('join');
        setError(joinAttempt.message);
        await fetchGroups();
        return;
      }

      if (hasInviteDeepLink) setTab('my-groups');

      await fetchGroups();
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [fetchGroups, joinGroupWithInvite]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim() || creating) return;

    setCreating(true);
    setError(null);
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newGroupName.trim() }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to create group');
      }

      setNewGroupName('');
      await fetchGroups();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create group');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinGroupId.trim() || !joinInviteCode.trim() || joining) return;

    setJoining(true);
    setError(null);
    try {
      const joinAttempt = await joinGroupWithInvite(joinGroupId, joinInviteCode);
      if (!joinAttempt.ok) {
        throw new Error(joinAttempt.message || 'Failed to join group');
      }

      setJoinGroupId('');
      setJoinInviteCode('');
      setTab('my-groups');
      await fetchGroups();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to join group');
    } finally {
      setJoining(false);
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    try {
      const res = await fetch(`/api/groups/${groupId}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete group');
      }
      await fetchGroups();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete group');
    }
  };

  const handleRemoveMember = async (groupId: string, userId: string) => {
    try {
      const res = await fetch(
        `/api/groups/${groupId}/members?user_id=${userId}`,
        { method: 'DELETE' },
      );
      if (!res.ok && res.status !== 204) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to remove member');
      }
      await fetchGroups();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove member');
    }
  };

  const handleRequestLoan = async (
    gameId: string,
    ownerId: string,
    groupId: string,
    borrowerId?: string,
  ) => {
    try {
      const res = await fetch('/api/loans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          game_id: gameId,
          owner_id: ownerId,
          borrower_id: borrowerId,
          group_id: groupId,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to request loan');
      }

      // Refresh the Navbar badge for the other participant's session as well
      // as our own via the custom event.
      window.dispatchEvent(new CustomEvent('kazu:loan-requested'));

      // Build a shareable copy-message so the requester can nudge the other
      // side via Signal or any other channel.
      const detail = groupDetails[groupId];
      if (detail) {
        const lendableGame = detail.lendable_games.find(
          (g) => g.game_id === gameId && g.user_id === ownerId,
        );
        if (lendableGame) {
          const op = lendableGame.owner_profile;
          const ownerName =
            op.display_name?.trim() ||
            op.account_hint?.trim() ||
            ownerId.slice(0, 8).toUpperCase();
          setLoanShareCopied(false);
          setLoanShareInfo({
            gameTitle: lendableGame.game.title,
            ownerName,
            groupName: detail.name,
          });
        }
      }

      await fetchGroups(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to request loan');
    }
  };

  const handleAcceptLoan = async (loanId: string) => {
    try {
      const res = await fetch(`/api/loans/${loanId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'approved' }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to accept loan request');
      }
      await fetchGroups(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to accept loan request');
    }
  };

  const handleCancelLoan = async (loanId: string) => {
    try {
      const res = await fetch(`/api/loans/${loanId}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to cancel loan request');
      }
      await fetchGroups(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to cancel loan request');
    }
  };

  const tabs: { key: Tab; label: string }[] = inviteOnlyFlow
    ? [{ key: 'my-groups', label: 'MY GROUPS' }]
    : [
        { key: 'my-groups', label: 'MY GROUPS' },
        { key: 'join', label: 'JOIN / CREATE' },
      ];

  const getLoanShareText = (info: LoanShareInfo | null): string => {
    if (!info || typeof window === 'undefined') return '';
    return buildLoanShareText(info, window.location.origin);
  };

  const copyLoanShareMessage = async () => {
    const text = getLoanShareText(loanShareInfo);
    try {
      await navigator.clipboard.writeText(text);
      setLoanShareCopied(true);
      setTimeout(() => setLoanShareCopied(false), 2800);
    } catch {
      setLoanShareCopied(false);
    }
  };

  if (redirectingToLogin) {
    const invite = redirectingToLogin === 'invite';
    return (
      <div className="relative z-10 px-6 py-24 flex flex-col items-center justify-center text-center">
        <p
          className="font-display text-sm tracking-widest uppercase mb-3"
          style={{ color: 'var(--accent)' }}
        >
          {invite ? 'Sign up to join' : 'Sign in required'}
        </p>
        <p className="text-sm max-w-sm" style={{ color: 'var(--text-muted)' }}>
          {invite
            ? 'Taking you to create an account so you can finish joining this group…'
            : 'Taking you to sign in. Afterward you’ll return here to manage groups.'}
        </p>
      </div>
    );
  }

  return (
    <div className="relative z-10 px-6 py-8">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1
            className="text-3xl md:text-4xl font-black font-display uppercase tracking-tighter mb-2"
            style={{ color: 'var(--accent)' }}
          >
            MY GROUPS
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--text-muted)' }}>
            A <strong style={{ color: 'var(--text-primary)' }}>group</strong> is
            an invite-only space: members see each other’s Switch libraries
            here and can request loans of physical copies. Create one for your
            crew, or join with a link and invite code from a friend.
          </p>
        </div>

        {/* Tab bar */}
        {tabs.length > 1 && (
          <div
            className="flex gap-1 mb-8 p-1 rounded-lg w-fit"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
          >
            {tabs.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className="px-5 py-2 rounded-md font-display text-[10px] tracking-[0.15em] transition-all duration-200"
                style={{
                  background: tab === key ? 'var(--bg-elevated)' : 'transparent',
                  color: tab === key ? 'var(--accent)' : 'var(--text-muted)',
                  boxShadow:
                    tab === key
                      ? '0 0 8px color-mix(in srgb, var(--accent) 20%, transparent)'
                      : 'none',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div
            className="mb-6 px-4 py-3 rounded-lg border text-sm font-display"
            style={{
              background: 'color-mix(in srgb, var(--accent-secondary) 8%, transparent)',
              borderColor: 'color-mix(in srgb, var(--accent-secondary) 30%, transparent)',
              color: 'var(--accent-secondary)',
            }}
          >
            {error}
          </div>
        )}

        {/* My Groups tab */}
        {tab === 'my-groups' && (
          <>
            {loading ? (
              <div className="space-y-6">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className="glass-card p-6">
                    <div className="skeleton h-6 w-48 mb-4" />
                    <div className="skeleton h-4 w-32 mb-6" />
                    <div className="flex gap-2 mb-6">
                      {Array.from({ length: 3 }).map((_, j) => (
                        <div key={j} className="skeleton h-8 w-24 rounded-full" />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="skeleton h-48 rounded-xl" />
                      <div className="skeleton h-48 rounded-xl" />
                    </div>
                  </div>
                ))}
              </div>
            ) : groups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div
                  className="text-6xl mb-6 opacity-20"
                  style={{ color: 'var(--accent)' }}
                >
                  <span className="font-display">⬡</span>
                </div>
                <h3
                  className="font-display text-xl mb-2 tracking-widest"
                  style={{ color: 'var(--accent)' }}
                >
                  NO SQUADS YET
                </h3>
                <p
                  className="text-sm max-w-xs mx-auto mb-6"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Create a group or join an existing one to start sharing games with your crew.
                </p>
                {!inviteOnlyFlow && (
                  <button
                    onClick={() => setTab('join')}
                    className="btn-neon btn-neon-solid text-xs"
                  >
                    CREATE OR JOIN
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {groups.map((group) => {
                  const detail = groupDetails[group.id];
                  if (!detail) {
                    return (
                      <div key={group.id} className="glass-card p-6">
                        <div className="skeleton h-6 w-48 mb-2" />
                        <div className="skeleton h-4 w-32" />
                      </div>
                    );
                  }
                  return (
                    <GroupPanel
                      key={group.id}
                      group={detail}
                      currentUserId={currentUserId}
                      loans={loans}
                      onRequestLoan={handleRequestLoan}
                      onAcceptLoan={handleAcceptLoan}
                      onCancelLoan={handleCancelLoan}
                      onDeleteGroup={handleDeleteGroup}
                      onRemoveMember={handleRemoveMember}
                    />
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Join / Create tab */}
        {tab === 'join' && (
          <div className="grid gap-8 md:grid-cols-2">
            {/* Create Group */}
            <div className="glass-card p-6">
              <h3
                className="font-display text-sm tracking-[0.15em] uppercase mb-1"
                style={{ color: 'var(--accent)' }}
              >
                CREATE GROUP
              </h3>
              <p className="text-xs mb-5" style={{ color: 'var(--text-muted)' }}>
                Start a new squad. You&apos;ll get an invite code to share.
              </p>

              <form onSubmit={handleCreateGroup} className="space-y-4">
                <div>
                  <label
                    htmlFor="group-name"
                    className="block text-[10px] font-display tracking-wider mb-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    GROUP NAME
                  </label>
                  <input
                    id="group-name"
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="e.g. Nintendo Crew"
                    className="input-neon"
                    maxLength={50}
                  />
                </div>
                <button
                  type="submit"
                  disabled={creating || !newGroupName.trim()}
                  className="btn-neon btn-neon-solid w-full text-xs disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {creating ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full border-2 border-void border-t-transparent animate-spin" />
                      CREATING...
                    </span>
                  ) : (
                    'CREATE GROUP'
                  )}
                </button>
              </form>
            </div>

            {/* Join Group */}
            <div className="glass-card p-6">
              <h3
                className="font-display text-sm tracking-[0.15em] uppercase mb-1"
                style={{ color: 'var(--accent)' }}
              >
                JOIN GROUP
              </h3>
              <p className="text-xs mb-5" style={{ color: 'var(--text-muted)' }}>
                Open a friend&apos;s invite link to fill this in automatically, or enter their group code
                (short) or legacy group ID (UUID) plus the join code they send you.
              </p>

              <form onSubmit={handleJoinGroup} className="space-y-4">
                <div>
                  <label
                    htmlFor="join-group-id"
                    className="block text-[10px] font-display tracking-wider mb-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    GROUP CODE OR GROUP ID
                  </label>
                  <input
                    id="join-group-id"
                    type="text"
                    value={joinGroupId}
                    onChange={(e) => setJoinGroupId(e.target.value)}
                    placeholder="e.g. short code from invite, or UUID"
                    className="input-neon"
                  />
                </div>
                <div>
                  <label
                    htmlFor="join-invite-code"
                    className="block text-[10px] font-display tracking-wider mb-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    JOIN CODE
                  </label>
                  <input
                    id="join-invite-code"
                    type="text"
                    value={joinInviteCode}
                    onChange={(e) => setJoinInviteCode(e.target.value)}
                    placeholder="From your friend"
                    className="input-neon"
                  />
                </div>
                <button
                  type="submit"
                  disabled={joining || !joinGroupId.trim() || !joinInviteCode.trim()}
                  className="btn-neon btn-neon-cyan w-full text-xs disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {joining ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full border-2 border-void border-t-transparent animate-spin" />
                      JOINING...
                    </span>
                  ) : (
                    'JOIN GROUP'
                  )}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Loan request share modal — shown after a successful loan request */}
      {loanShareInfo &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <button
              type="button"
              className="absolute inset-0 bg-black/70"
              onClick={() => setLoanShareInfo(null)}
              aria-label="Close share modal"
            />
            <div
              className="relative w-full max-w-lg rounded-xl border p-5"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="loan-share-modal-title"
            >
              <h3
                id="loan-share-modal-title"
                className="font-display text-sm tracking-[0.15em] uppercase mb-1"
                style={{ color: 'var(--accent)' }}
              >
                REQUEST SENT
              </h3>
              <p
                className="text-xs mb-3 leading-relaxed"
                style={{ color: 'var(--text-muted)' }}
              >
                Your request for{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {loanShareInfo.gameTitle}
                </strong>{' '}
                is pending. Copy the message below to nudge{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {loanShareInfo.ownerName}
                </strong>{' '}
                via Signal or any other channel.
              </p>
              <label htmlFor="loan-share-message" className="sr-only">
                Shareable loan request message
              </label>
              <textarea
                id="loan-share-message"
                readOnly
                rows={6}
                value={getLoanShareText(loanShareInfo)}
                className="input-neon w-full text-xs mb-3 resize-y font-sans leading-relaxed min-h-[120px]"
                style={{ background: 'var(--bg-elevated)' }}
                onFocus={(e) => e.currentTarget.select()}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setLoanShareInfo(null)}
                  className="btn-neon text-xs flex-1 min-w-[6rem]"
                >
                  CLOSE
                </button>
                <button
                  type="button"
                  onClick={() => void copyLoanShareMessage()}
                  className="btn-neon btn-neon-solid text-xs flex-1 min-w-[6rem]"
                >
                  {loanShareCopied ? 'COPIED' : 'COPY MESSAGE'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
