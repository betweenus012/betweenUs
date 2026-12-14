-- =============================================================================
-- BETWEEN US — 0003 Messages
-- One private conversation per space, text/image/voice messages, replies,
-- reactions, per-user saved messages and private (never shared) read state.
-- =============================================================================

create type public.message_kind as enum ('text', 'image', 'voice');

-- -----------------------------------------------------------------------------
-- conversations — created automatically with the space
-- -----------------------------------------------------------------------------

create table public.conversations (
  id         uuid primary key default gen_random_uuid(),
  space_id   uuid not null unique references public.friendship_spaces (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function private.create_space_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.conversations (space_id) values (new.id)
  on conflict (space_id) do nothing;
  return new;
end;
$$;

create trigger friendship_spaces_create_conversation
  after insert on public.friendship_spaces
  for each row execute function private.create_space_conversation();

-- Backfill for any space that already exists.
insert into public.conversations (space_id)
select s.id from public.friendship_spaces s
on conflict (space_id) do nothing;

-- -----------------------------------------------------------------------------
-- Storage-backed attachment validation (shared with Life Updates)
--
-- Attachment paths must be `<space_id>/<uploader_id>/...` inside the expected
-- bucket and the object must already exist. MIME type and size are copied from
-- the storage object's server-side metadata, never trusted from the client.
-- -----------------------------------------------------------------------------

create or replace function private.storage_object_meta(
  p_bucket text, p_path text, p_space_id uuid, p_uploader uuid,
  out mime text, out size_bytes bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_path is null
     or split_part(p_path, '/', 1) <> p_space_id::text
     or split_part(p_path, '/', 2) <> p_uploader::text then
    raise exception 'attachment_path_invalid' using errcode = '22023';
  end if;

  select o.metadata ->> 'mimetype', (o.metadata ->> 'size')::bigint
    into mime, size_bytes
    from storage.objects o
   where o.bucket_id = p_bucket and o.name = p_path;

  if not found then
    raise exception 'attachment_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function private.storage_object_meta(text, text, uuid, uuid) from public;

-- -----------------------------------------------------------------------------
-- messages
-- -----------------------------------------------------------------------------

create table public.messages (
  id                     uuid primary key default gen_random_uuid(),
  conversation_id        uuid not null references public.conversations (id) on delete cascade,
  space_id               uuid not null references public.friendship_spaces (id) on delete cascade,
  sender_id              uuid references public.profiles (id) on delete set null,
  kind                   public.message_kind not null default 'text',
  body                   text check (body is null or char_length(body) <= 4000),
  attachment_path        text check (attachment_path is null or char_length(attachment_path) <= 512),
  attachment_mime        text,
  attachment_size        bigint,
  attachment_duration_ms integer check (attachment_duration_ms is null or attachment_duration_ms between 0 and 900000),
  reply_to_id            uuid references public.messages (id) on delete set null,
  client_id              uuid,
  created_at             timestamptz not null default now(),
  deleted_at             timestamptz,

  constraint messages_content check (
    deleted_at is not null
    or (kind = 'text'  and body is not null and char_length(trim(body)) > 0 and attachment_path is null)
    or (kind = 'image' and attachment_path is not null)
    or (kind = 'voice' and attachment_path is not null)
  ),
  constraint messages_client_id_unique unique (sender_id, client_id)
);

comment on column public.messages.client_id is 'Client-generated id for idempotent optimistic sends.';
comment on column public.messages.deleted_at is 'Sender-controlled deletion: content is erased, the row remains as a tombstone for reply threads.';

create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index messages_space_created_idx on public.messages (space_id, created_at desc);
create index messages_reply_to_idx on public.messages (reply_to_id) where reply_to_id is not null;

create or replace function private.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta record;
begin
  -- space_id is always derived from the conversation, never trusted.
  select c.space_id into new.space_id from public.conversations c where c.id = new.conversation_id;
  if new.space_id is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  new.created_at := now();
  new.deleted_at := null;

  if new.reply_to_id is not null and not exists (
    select 1 from public.messages m
     where m.id = new.reply_to_id and m.conversation_id = new.conversation_id
  ) then
    raise exception 'reply_target_invalid' using errcode = '22023';
  end if;

  if new.kind = 'text' then
    new.attachment_path := null;
    new.attachment_mime := null;
    new.attachment_size := null;
    new.attachment_duration_ms := null;
  else
    select * into v_meta from private.storage_object_meta(
      case new.kind when 'image' then 'images' else 'voice' end,
      new.attachment_path, new.space_id, new.sender_id);
    new.attachment_mime := v_meta.mime;
    new.attachment_size := v_meta.size_bytes;
    if new.kind = 'voice' then
      new.body := null;
    end if;
  end if;

  return new;
end;
$$;

create trigger messages_before_insert
  before insert on public.messages
  for each row execute function private.messages_before_insert();

-- -----------------------------------------------------------------------------
-- message_reactions
-- -----------------------------------------------------------------------------

create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  emoji      text not null check (char_length(emoji) between 1 and 16),
  space_id   uuid not null references public.friendship_spaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index message_reactions_space_idx on public.message_reactions (space_id);

create or replace function private.message_reactions_set_space()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select m.space_id into new.space_id
    from public.messages m
   where m.id = new.message_id and m.deleted_at is null;
  if new.space_id is null then
    raise exception 'message_not_found' using errcode = 'P0002';
  end if;
  return new;
end;
$$;

create trigger message_reactions_set_space
  before insert on public.message_reactions
  for each row execute function private.message_reactions_set_space();

-- -----------------------------------------------------------------------------
-- saved_messages (personal bookmarks)
-- -----------------------------------------------------------------------------

create table public.saved_messages (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);

create index saved_messages_message_idx on public.saved_messages (message_id);

-- -----------------------------------------------------------------------------
-- conversation_reads — private unread tracking (no forced read receipts)
-- -----------------------------------------------------------------------------

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

comment on table public.conversation_reads is 'Each person''s own read position. Readable only by its owner, so it never acts as a read receipt.';

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.saved_messages enable row level security;
alter table public.conversation_reads enable row level security;

create policy "conversations: members read"
  on public.conversations for select to authenticated
  using (private.is_space_member(space_id));

create policy "messages: members read"
  on public.messages for select to authenticated
  using (private.is_space_member(space_id));

create policy "messages: send as self"
  on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "reactions: members read"
  on public.message_reactions for select to authenticated
  using (private.is_space_member(space_id));

create policy "reactions: add own"
  on public.message_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_space_member(space_id));

create policy "reactions: remove own"
  on public.message_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "saved_messages: owner only"
  on public.saved_messages for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.messages m
                 where m.id = message_id and private.is_space_member(m.space_id))
  );

create policy "conversation_reads: owner only"
  on public.conversation_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.conversations c
                 where c.id = conversation_id and private.is_space_member(c.space_id))
  );

revoke all on public.conversations, public.messages, public.message_reactions,
              public.saved_messages, public.conversation_reads
  from anon, authenticated;
grant select on public.conversations to authenticated;
grant select on public.messages to authenticated;
grant insert (conversation_id, sender_id, kind, body, attachment_path,
              attachment_duration_ms, reply_to_id, client_id)
  on public.messages to authenticated;
grant select, delete on public.message_reactions to authenticated;
grant insert (message_id, user_id, emoji) on public.message_reactions to authenticated;
grant select, insert, delete on public.saved_messages to authenticated;
grant select, insert, update, delete on public.conversation_reads to authenticated;

-- -----------------------------------------------------------------------------
-- RPCs
-- -----------------------------------------------------------------------------

-- Sender-controlled deletion. Erases content; returns the storage path (if
-- any) so the client can remove the file from storage afterwards.
create or replace function public.delete_message(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  select m.attachment_path into v_path
    from public.messages m
   where m.id = p_message_id
     and m.sender_id = (select auth.uid())
     and m.deleted_at is null
   for update;
  if not found then
    raise exception 'message_not_found' using errcode = 'P0002';
  end if;

  update public.messages
     set deleted_at = now(),
         body = null,
         attachment_path = null,
         attachment_mime = null,
         attachment_size = null,
         attachment_duration_ms = null
   where id = p_message_id;

  delete from public.message_reactions where message_id = p_message_id;
  delete from public.saved_messages where message_id = p_message_id;

  return v_path;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.conversations c
                  where c.id = p_conversation_id and private.is_space_member(c.space_id)) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, (select auth.uid()), now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

create or replace function public.unread_message_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.messages m
    join public.friendship_members fm
      on fm.space_id = m.space_id and fm.user_id = (select auth.uid())
    left join public.conversation_reads r
      on r.conversation_id = m.conversation_id and r.user_id = fm.user_id
   where m.sender_id is distinct from fm.user_id
     and m.deleted_at is null
     and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz);
$$;

revoke all on function public.delete_message(uuid) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
revoke all on function public.unread_message_count() from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.unread_message_count() to authenticated;

revoke all on function private.create_space_conversation() from public;
revoke all on function private.messages_before_insert() from public;
revoke all on function private.message_reactions_set_space() from public;
