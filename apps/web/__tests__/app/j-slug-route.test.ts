import { describe, expect, mock, test } from 'bun:test';
import { NextRequest } from 'next/server';
import { createQueuedSupabaseMock } from '../../test/supabase-mock';

let currentMock: ReturnType<typeof createQueuedSupabaseMock>;

mock.module('@/lib/supabase/server', () => ({
  createClient: () => currentMock,
}));

describe('GET /j/[slug]', () => {
  test('404 when slug format invalid', async () => {
    currentMock = createQueuedSupabaseMock(null, [], []);
    const { GET } = await import('@/app/j/[slug]/route');
    const req = new NextRequest('http://localhost/j/ab');
    const res = await GET(req, { params: { slug: 'ab' } });
    expect(res.status).toBe(404);
  });

  test('404 when group not found', async () => {
    currentMock = createQueuedSupabaseMock(null, [], [{ data: [], error: null }]);
    const { GET } = await import('@/app/j/[slug]/route');
    const req = new NextRequest('http://localhost/j/slug234abc');
    const res = await GET(req, { params: { slug: 'slug234abc' } });
    expect(res.status).toBe(404);
  });

  test('302 redirects to groups with join params', async () => {
    currentMock = createQueuedSupabaseMock(
      null,
      [],
      [
        {
          data: [
            {
              group_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
              invite_code: 'sekret',
            },
          ],
          error: null,
        },
      ],
    );
    const { GET } = await import('@/app/j/[slug]/route');
    const req = new NextRequest('http://localhost/j/slug234abc');
    const res = await GET(req, { params: { slug: 'slug234abc' } });
    expect(res.status).toBe(302);
    const loc = res.headers.get('location');
    expect(loc).toBe(
      'http://localhost/groups?join=a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11&invite=sekret',
    );
  });
});
