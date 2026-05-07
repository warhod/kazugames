import { describe, expect, test } from 'bun:test';
import {
  buildGroupInviteLegacyUrl,
  buildGroupInviteShareUrl,
  generateGroupInviteCode,
  isValidJoinSlugFormat,
  looksLikeGroupUuid,
  parseGroupInviteFromLocation,
} from '@/lib/group-invite';

describe('generateGroupInviteCode', () => {
  test('length 6 and only 62-char alphabet', () => {
    for (let i = 0; i < 30; i++) {
      const c = generateGroupInviteCode();
      expect(c).toHaveLength(6);
      expect(/^[0-9A-Za-z]{6}$/.test(c)).toBe(true);
    }
  });
});

describe('parseGroupInviteFromLocation', () => {
  test('parses join and invite from query', () => {
    const r = parseGroupInviteFromLocation({
      search: '?join=abc-uuid&invite=CODE1',
      hash: '',
    });
    expect(r.join).toBe('abc-uuid');
    expect(r.invite).toBe('CODE1');
    expect(r.hasInviteDeepLink).toBe(true);
  });

  test('legacy hash invite when join in query', () => {
    const r = parseGroupInviteFromLocation({
      search: '?join=g1',
      hash: '#invite=hello%20world',
    });
    expect(r.join).toBe('g1');
    expect(r.invite).toBe('hello world');
    expect(r.hasInviteDeepLink).toBe(true);
  });

  test('no deep link without join', () => {
    const r = parseGroupInviteFromLocation({
      search: '',
      hash: '#invite=only',
    });
    expect(r.join).toBe('');
    expect(r.invite).toBe('only');
    expect(r.hasInviteDeepLink).toBe(false);
  });
});

describe('buildGroupInviteShareUrl', () => {
  test('short /j/{slug} path', () => {
    const u = buildGroupInviteShareUrl('https://example.com', 'abc234xyz');
    expect(u).toBe('https://example.com/j/abc234xyz');
  });
});

describe('buildGroupInviteLegacyUrl', () => {
  test('includes join and invite query params', () => {
    const u = buildGroupInviteLegacyUrl('https://example.com', 'gid', 'xyz');
    expect(u).toBe('https://example.com/groups?join=gid&invite=xyz');
  });
});

describe('looksLikeGroupUuid', () => {
  test('accepts standard uuid', () => {
    expect(
      looksLikeGroupUuid('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'),
    ).toBe(true);
  });

  test('rejects short group code', () => {
    expect(looksLikeGroupUuid('abc234xyz')).toBe(false);
  });
});

describe('isValidJoinSlugFormat', () => {
  test('accepts 6–16 lowercase alphanumeric', () => {
    expect(isValidJoinSlugFormat('abc123')).toBe(true);
    expect(isValidJoinSlugFormat('abcdefghijklmnop')).toBe(true);
  });

  test('rejects invalid', () => {
    expect(isValidJoinSlugFormat('ab')).toBe(false);
    expect(isValidJoinSlugFormat('has-hyphen')).toBe(false);
  });
});
