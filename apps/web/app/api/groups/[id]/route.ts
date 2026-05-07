import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { DbPublicProfile } from '@/lib/database.types';
import { generateJoinSlug } from '@/lib/group-invite';

const PROFILE_FIELDS =
  'user_id, display_name, account_hint, friend_code, nintendo_profile_url' as const;

type ProfileRow = {
  user_id: string;
  display_name: string | null;
  account_hint: string | null;
  friend_code: string | null;
  nintendo_profile_url: string | null;
};

function toPublicProfile(row: ProfileRow | undefined): DbPublicProfile {
  if (!row) {
    return {
      display_name: null,
      account_hint: null,
      friend_code: null,
      nintendo_profile_url: null,
    };
  }
  return {
    display_name: row.display_name,
    account_hint: row.account_hint,
    friend_code: row.friend_code,
    nintendo_profile_url: row.nintendo_profile_url,
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [groupRes, membersRes] = await Promise.all([
    supabase
      .from('groups')
      .select('*')
      .eq('id', params.id)
      .single(),
    supabase
      .from('group_members')
      .select('user_id, joined_at')
      .eq('group_id', params.id),
  ]);

  const { data: group, error: groupErr } = groupRes;
  const members = membersRes.data ?? [];

  if (groupErr || !group) {
    return NextResponse.json({ error: 'Group not found' }, { status: 404 });
  }

  const isMember = members.some((m) => m.user_id === user.id);
  if (!isMember) {
    return NextResponse.json({ error: 'Not a member of this group' }, { status: 403 });
  }

  // Older DBs or pre-migration groups may lack join_slug; owner can assign one on first load
  // so invite copy always has a `/j/{slug}` URL (RLS allows only owner to update groups).
  let resolvedGroup = group;
  const rawSlug = (group as { join_slug?: string | null }).join_slug;
  const slugMissing = !rawSlug || !String(rawSlug).trim();
  if (slugMissing && group.owner_id === user.id) {
    const maxAttempts = 8;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const join_slug = generateJoinSlug();
      const res = await supabase
        .from('groups')
        .update({ join_slug })
        .eq('id', params.id)
        .select()
        .single();
      if (!res.error && res.data) {
        resolvedGroup = res.data;
        break;
      }
      const code = (res.error as { code?: string } | null)?.code;
      if (code !== '23505' || attempt === maxAttempts - 1) {
        break;
      }
    }
  }

  const memberIds = members.map((m) => m.user_id);

  // Parallelize secondary queries: games and profiles
  const [gamesRes, profilesRes] = await Promise.all([
    supabase
      .from('user_games')
      .select('*, game:games(*)')
      .in('user_id', memberIds.length > 0 ? memberIds : ['__none__'])
      .eq('lendable', true),
    memberIds.length > 0
      ? supabase
          .from('profiles')
          .select(PROFILE_FIELDS)
          .in('user_id', memberIds)
      : Promise.resolve({ data: [] }),
  ]);

  const lendableGames = gamesRes.data ?? [];
  const profileRows = (profilesRes.data ?? []) as ProfileRow[];

  const profileByUserId = new Map(profileRows.map((p) => [p.user_id, p]));

  const membersWithProfiles = (members ?? []).map((m) => ({
    user_id: m.user_id,
    joined_at: m.joined_at,
    profile: toPublicProfile(profileByUserId.get(m.user_id)),
  }));

  const lendableWithOwners = (lendableGames ?? []).map((ug: { user_id: string }) => ({
    ...ug,
    owner_profile: toPublicProfile(profileByUserId.get(ug.user_id)),
  }));

  return NextResponse.json({
    ...resolvedGroup,
    members: membersWithProfiles,
    lendable_games: lendableWithOwners,
  });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: group } = await supabase
    .from('groups')
    .select('owner_id')
    .eq('id', params.id)
    .single();

  if (!group) {
    return NextResponse.json({ error: 'Group not found' }, { status: 404 });
  }

  if (group.owner_id !== user.id) {
    return NextResponse.json({ error: 'Only the group owner can delete' }, { status: 403 });
  }

  await supabase.from('group_members').delete().eq('group_id', params.id);

  const { error } = await supabase
    .from('groups')
    .delete()
    .eq('id', params.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return new NextResponse(null, { status: 204 });
}
