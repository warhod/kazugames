/**
 * Random group invite secret: 6 chars from 62 alphanumerics → 62^6 ≈ 5.7×10^10 possibilities,
 * ample with DB uniqueness + retry. Includes ambiguous 0/O/1/l; friends usually copy-paste.
 * (Older groups may still have longer codes from the previous generator.)
 */
const GROUP_INVITE_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const GROUP_INVITE_CODE_LENGTH = 6;

export function generateGroupInviteCode(): string {
  let code = '';
  const bytes = crypto.getRandomValues(new Uint8Array(GROUP_INVITE_CODE_LENGTH));
  for (let i = 0; i < GROUP_INVITE_CODE_LENGTH; i++) {
    code += GROUP_INVITE_ALPHABET[bytes[i]! % GROUP_INVITE_ALPHABET.length]!;
  }
  return code;
}

/** Slugs are stored lowercase; new groups use this alphabet (no ambiguous 0/O/1/l). */
const JOIN_SLUG_CHARS = '23456789abcdefghjkmnpqrstuvwxyz';

/** Minimum length matches backfilled hex prefixes; max leaves room for future formats. */
export const JOIN_SLUG_PATTERN = /^[a-z0-9]{6,16}$/;

export function generateJoinSlug(): string {
  let code = '';
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  for (let i = 0; i < bytes.length; i++) {
    code += JOIN_SLUG_CHARS[bytes[i]! % JOIN_SLUG_CHARS.length]!;
  }
  return code;
}

export function isValidJoinSlugFormat(slug: string): boolean {
  return JOIN_SLUG_PATTERN.test(slug.trim().toLowerCase());
}

/** True if the value looks like a Postgres uuid (legacy manual join field). */
export function looksLikeGroupUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s.trim());
}

/**
 * Parse group invite deep-link from a URL or Location (join + invite in query and/or legacy hash).
 */
export function parseGroupInviteFromLocation(loc: Pick<Location, 'search' | 'hash'>): {
  join: string;
  invite: string;
  hasInviteDeepLink: boolean;
} {
  const params = new URLSearchParams(loc.search);
  const join = params.get('join')?.trim() ?? '';
  let invite = params.get('invite')?.trim() ?? '';

  if (!invite && loc.hash) {
    const rawHash = loc.hash.replace(/^#/, '');
    const inviteMatch = rawHash.match(/^invite=(.*)$/);
    const inviteEncoded = inviteMatch?.[1];
    if (inviteEncoded) {
      try {
        invite = decodeURIComponent(inviteEncoded);
      } catch {
        invite = inviteEncoded;
      }
    }
  }

  const hasInviteDeepLink = join.length > 0;
  return { join, invite, hasInviteDeepLink };
}

/** Short invite link; resolves server-side to the full join query on `/groups`. */
export function buildGroupInviteShareUrl(origin: string, joinSlug: string): string {
  const base = origin.replace(/\/$/, '');
  const slug = joinSlug.trim().toLowerCase();
  return `${base}/j/${encodeURIComponent(slug)}`;
}

/** Long-form link (still supported for bookmarks and redirects from `/j/...`). */
export function buildGroupInviteLegacyUrl(origin: string, groupId: string, inviteCode: string): string {
  const u = new URL(`${origin.replace(/\/$/, '')}/groups`);
  u.searchParams.set('join', groupId);
  u.searchParams.set('invite', inviteCode);
  return u.href;
}
