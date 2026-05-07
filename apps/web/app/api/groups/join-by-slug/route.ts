import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isValidJoinSlugFormat } from '@/lib/group-invite';

type ResolveRow = { group_id: string; invite_code: string };

export async function POST(request: NextRequest) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const join_slug = typeof body.join_slug === 'string' ? body.join_slug.trim().toLowerCase() : '';
  const invite_code =
    typeof body.invite_code === 'string' ? body.invite_code.trim() : '';

  if (!join_slug || !invite_code) {
    return NextResponse.json(
      { error: 'join_slug and invite_code are required' },
      { status: 400 },
    );
  }

  if (!isValidJoinSlugFormat(join_slug)) {
    return NextResponse.json({ error: 'Invalid group code' }, { status: 400 });
  }

  const { data, error: rpcErr } = await supabase.rpc('resolve_group_invite', {
    p_join_slug: join_slug,
  });

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 500 });
  }

  const rows = (Array.isArray(data) ? data : data ? [data] : []) as ResolveRow[];
  const resolved = rows[0];
  if (!resolved?.group_id) {
    return NextResponse.json({ error: 'Group not found' }, { status: 404 });
  }

  if (resolved.invite_code !== invite_code) {
    return NextResponse.json({ error: 'Invalid invite code' }, { status: 403 });
  }

  const groupId = resolved.group_id;

  const { data: existing } = await supabase
    .from('group_members')
    .select('id')
    .eq('group_id', groupId)
    .eq('user_id', user.id)
    .single();

  if (existing) {
    return NextResponse.json({ error: 'Already a member' }, { status: 409 });
  }

  const { error } = await supabase
    .from('group_members')
    .insert({ group_id: groupId, user_id: user.id });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ joined: true, group_id: groupId }, { status: 201 });
}
