import { describe, expect, mock, test } from 'bun:test';
import { NextRequest } from 'next/server';
import { createQueuedSupabaseMock } from '../../test/supabase-mock';

let currentMock: ReturnType<typeof createQueuedSupabaseMock>;

mock.module('@/lib/supabase/server', () => ({
  createClient: () => currentMock,
}));

describe('POST /api/groups/join-by-slug', () => {
  test('401 when anonymous', async () => {
    currentMock = createQueuedSupabaseMock(null, [], []);
    const { POST } = await import('@/app/api/groups/join-by-slug/route');
    const req = new NextRequest('http://localhost/api/groups/join-by-slug', {
      method: 'POST',
      body: JSON.stringify({ join_slug: 'abc234xyz', invite_code: 'x' }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  test('400 when fields missing', async () => {
    currentMock = createQueuedSupabaseMock({ id: 'u1' }, [], []);
    const { POST } = await import('@/app/api/groups/join-by-slug/route');
    const req = new NextRequest('http://localhost/api/groups/join-by-slug', {
      method: 'POST',
      body: JSON.stringify({ join_slug: 'abc234xyz' }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  test('400 when slug format invalid', async () => {
    currentMock = createQueuedSupabaseMock({ id: 'u1' }, [], []);
    const { POST } = await import('@/app/api/groups/join-by-slug/route');
    const req = new NextRequest('http://localhost/api/groups/join-by-slug', {
      method: 'POST',
      body: JSON.stringify({ join_slug: 'no!good', invite_code: 'x' }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  test('403 when invite code wrong', async () => {
    currentMock = createQueuedSupabaseMock(
      { id: 'u1' },
      [],
      [{ data: [{ group_id: 'grp-1', invite_code: 'good' }], error: null }],
    );
    const { POST } = await import('@/app/api/groups/join-by-slug/route');
    const req = new NextRequest('http://localhost/api/groups/join-by-slug', {
      method: 'POST',
      body: JSON.stringify({ join_slug: 'slug234abc', invite_code: 'bad' }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  test('404 when slug unknown', async () => {
    currentMock = createQueuedSupabaseMock(
      { id: 'u1' },
      [],
      [{ data: [], error: null }],
    );
    const { POST } = await import('@/app/api/groups/join-by-slug/route');
    const req = new NextRequest('http://localhost/api/groups/join-by-slug', {
      method: 'POST',
      body: JSON.stringify({ join_slug: 'slug234abc', invite_code: 'x' }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await POST(req);
    expect(res.status).toBe(404);
  });

  test('201 joins group', async () => {
    currentMock = createQueuedSupabaseMock(
      { id: 'u1' },
      [
        { data: null, error: null },
        { data: {}, error: null },
      ],
      [{ data: [{ group_id: 'grp-1', invite_code: 'secret' }], error: null }],
    );
    const { POST } = await import('@/app/api/groups/join-by-slug/route');
    const req = new NextRequest('http://localhost/api/groups/join-by-slug', {
      method: 'POST',
      body: JSON.stringify({ join_slug: 'slug234abc', invite_code: 'secret' }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ joined: true, group_id: 'grp-1' });
  });

  test('409 when already member', async () => {
    currentMock = createQueuedSupabaseMock(
      { id: 'u1' },
      [{ data: { id: 'mem-1' }, error: null }],
      [{ data: [{ group_id: 'grp-1', invite_code: 'secret' }], error: null }],
    );
    const { POST } = await import('@/app/api/groups/join-by-slug/route');
    const req = new NextRequest('http://localhost/api/groups/join-by-slug', {
      method: 'POST',
      body: JSON.stringify({ join_slug: 'slug234abc', invite_code: 'secret' }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await POST(req);
    expect(res.status).toBe(409);
  });
});
