import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isValidJoinSlugFormat } from '@/lib/group-invite';

type ResolveRow = { group_id: string; invite_code: string };

export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } },
) {
  const raw = params.slug?.trim() ?? '';
  const slug = decodeURIComponent(raw).trim().toLowerCase();

  if (!isValidJoinSlugFormat(slug)) {
    return new NextResponse('Invalid invite link.', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  const supabase = createClient();
  const { data, error } = await supabase.rpc('resolve_group_invite', {
    p_join_slug: slug,
  });

  if (error) {
    return new NextResponse('Could not resolve invite link.', {
      status: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  const rows = (Array.isArray(data) ? data : data ? [data] : []) as ResolveRow[];
  const row = rows[0];
  if (!row?.group_id || !row?.invite_code) {
    return new NextResponse('Invite link not found.', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  const dest = new URL('/groups', request.nextUrl.origin);
  dest.searchParams.set('join', row.group_id);
  dest.searchParams.set('invite', row.invite_code);
  return NextResponse.redirect(dest, 302);
}
