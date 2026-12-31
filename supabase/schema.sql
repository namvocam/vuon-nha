-- Vườn Nhà: bảng và hàm cho phần chơi trên mạng.
-- Cách dùng: Supabase Dashboard > SQL Editor > dán toàn bộ file này > Run.
-- Chạy lại nhiều lần được; không xóa dữ liệu đang có.
--
-- Mọi thứ mang tiền tố vuon_nha_. Bật RLS và không có chính sách nào: chỉ máy chủ
-- của game (dùng khóa bí mật, vai service_role) đọc ghi được; trình duyệt thì không.

create table if not exists vuon_nha_users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text not null,
  created_at bigint not null,
  failed_logins int not null default 0,
  locked_until bigint not null default 0,
  help_xp_day text not null default '',
  help_xp_count int not null default 0,
  board_seen_at bigint not null,
  log_seen_at bigint not null,
  last_message_at bigint not null default 0
);

create table if not exists vuon_nha_sessions (
  token_hash text primary key,
  user_id uuid not null references vuon_nha_users (id) on delete cascade,
  expires_at bigint not null
);
create index if not exists vuon_nha_sessions_user_idx on vuon_nha_sessions (user_id);

create table if not exists vuon_nha_farms (
  user_id uuid primary key references vuon_nha_users (id) on delete cascade,
  state jsonb not null,
  rev int not null default 0,
  last_cmd_id text,
  updated_at timestamptz not null default now()
);

-- Một dòng cho mỗi cặp, luôn user_a < user_b.
create table if not exists vuon_nha_friendships (
  user_a uuid not null references vuon_nha_users (id) on delete cascade,
  user_b uuid not null references vuon_nha_users (id) on delete cascade,
  status text not null check (status in ('pending', 'friends')),
  requester_id uuid not null,
  created_at bigint not null,
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index if not exists vuon_nha_friendships_b_idx on vuon_nha_friendships (user_b);

-- seq: thứ tự thêm vào, để hai dòng cùng thời điểm vẫn có thứ tự cố định.
create table if not exists vuon_nha_messages (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  farm_owner_id uuid not null references vuon_nha_users (id) on delete cascade,
  author_id uuid not null references vuon_nha_users (id) on delete cascade,
  body text not null,
  at bigint not null
);
create index if not exists vuon_nha_messages_board_idx on vuon_nha_messages (farm_owner_id, at desc, seq desc);

create table if not exists vuon_nha_log (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  farm_owner_id uuid not null references vuon_nha_users (id) on delete cascade,
  actor_id uuid not null references vuon_nha_users (id) on delete cascade,
  kind text not null check (kind in ('help', 'steal')),
  plot int not null,
  crop_id text not null,
  qty int not null,
  incident text,
  at bigint not null
);
create index if not exists vuon_nha_log_farm_idx on vuon_nha_log (farm_owner_id, at desc, seq desc);

alter table vuon_nha_users enable row level security;
alter table vuon_nha_sessions enable row level security;
alter table vuon_nha_farms enable row level security;
alter table vuon_nha_friendships enable row level security;
alter table vuon_nha_messages enable row level security;
alter table vuon_nha_log enable row level security;

revoke all on table vuon_nha_users, vuon_nha_sessions, vuon_nha_farms, vuon_nha_friendships, vuon_nha_messages, vuon_nha_log
  from public, anon, authenticated;
grant all on table vuon_nha_users, vuon_nha_sessions, vuon_nha_farms, vuon_nha_friendships, vuon_nha_messages, vuon_nha_log
  to service_role;

-- Thêm người chơi và vườn trong một giao dịch. Trùng tên đăng nhập: trả null.
create or replace function vuon_nha_register(p_username text, p_password_hash text, p_farm jsonb, p_now bigint)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into vuon_nha_users (username, password_hash, created_at, board_seen_at, log_seen_at)
  values (p_username, p_password_hash, p_now, p_now, p_now)
  on conflict (username) do nothing
  returning id into v_id;
  if v_id is null then
    return null;
  end if;
  insert into vuon_nha_farms (user_id, state) values (v_id, p_farm);
  return v_id;
end;
$$;

-- Ghi nhận một lần sắp thử mật khẩu. Một lệnh update duy nhất, nên nhiều yêu cầu cùng lúc
-- không đếm thiếu. Đang bị khóa: trả false. Còn lại: đếm thêm một lần và trả true;
-- lần thứ p_max thì khóa tới p_now + p_lock_ms và đưa bộ đếm về 0.
create or replace function vuon_nha_begin_login(p_user uuid, p_now bigint, p_max int, p_lock_ms bigint)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  update vuon_nha_users
  set
    locked_until = case when failed_logins + 1 >= p_max then p_now + p_lock_ms else locked_until end,
    failed_logins = case when failed_logins + 1 >= p_max then 0 else failed_logins + 1 end
  where id = p_user and locked_until <= p_now
  returning id into v_id;
  return v_id is not null;
end;
$$;

-- Một lần giúp hoặc hái trộm: ghi vườn chủ, vườn khách (nếu có), số kinh nghiệm giúp
-- trong ngày (nếu có) và một dòng nhật ký. Ghi tất cả hoặc không gì.
-- Trả false và không ghi gì nếu rev của bất kỳ vườn nào đã khác số được đưa.
create or replace function vuon_nha_commit_visit(p jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := (p -> 'owner' ->> 'id')::uuid;
  v_visitor uuid := (p -> 'visitor' ->> 'id')::uuid;
  v_owner_rev int;
  v_visitor_rev int;
  r record;
begin
  -- Khóa các vườn theo thứ tự user_id tăng dần để hai lượt cùng lúc không khóa chéo nhau.
  for r in
    select user_id, rev from vuon_nha_farms
    where user_id = v_owner or user_id = v_visitor
    order by user_id
    for update
  loop
    if r.user_id = v_owner then
      v_owner_rev := r.rev;
    else
      v_visitor_rev := r.rev;
    end if;
  end loop;

  if v_owner_rev is null or v_owner_rev <> (p -> 'owner' ->> 'rev')::int then
    return false;
  end if;
  if v_visitor is not null and v_visitor <> v_owner
     and (v_visitor_rev is null or v_visitor_rev <> (p -> 'visitor' ->> 'rev')::int) then
    return false;
  end if;

  update vuon_nha_farms
  set state = p -> 'owner' -> 'state', rev = rev + 1, updated_at = now()
  where user_id = v_owner;

  if v_visitor is not null and v_visitor <> v_owner then
    update vuon_nha_farms
    set state = p -> 'visitor' -> 'state', rev = rev + 1, updated_at = now()
    where user_id = v_visitor;
  end if;

  if jsonb_typeof(p -> 'helpXp') = 'object' then
    update vuon_nha_users
    set help_xp_day = p -> 'helpXp' ->> 'day', help_xp_count = (p -> 'helpXp' ->> 'count')::int
    where id = (p -> 'helpXp' ->> 'userId')::uuid;
  end if;

  insert into vuon_nha_log (farm_owner_id, actor_id, kind, plot, crop_id, qty, incident, at)
  values (
    (p -> 'log' ->> 'farmOwnerId')::uuid,
    (p -> 'log' ->> 'actorId')::uuid,
    p -> 'log' ->> 'kind',
    (p -> 'log' ->> 'plot')::int,
    p -> 'log' ->> 'cropId',
    (p -> 'log' ->> 'qty')::int,
    p -> 'log' ->> 'incident',
    (p -> 'log' ->> 'at')::bigint
  );

  -- Giữ 100 dòng nhật ký mới nhất của vườn này.
  delete from vuon_nha_log
  where id in (
    select id from vuon_nha_log
    where farm_owner_id = (p -> 'log' ->> 'farmOwnerId')::uuid
    order by at desc, seq desc
    offset 100
  );

  return true;
end;
$$;

-- Thêm một lời nhắn rồi giữ 200 lời mới nhất của bảng tin đó.
create or replace function vuon_nha_add_message(p_owner uuid, p_author uuid, p_body text, p_now bigint)
returns vuon_nha_messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row vuon_nha_messages;
begin
  insert into vuon_nha_messages (farm_owner_id, author_id, body, at)
  values (p_owner, p_author, p_body, p_now)
  returning * into v_row;

  delete from vuon_nha_messages
  where id in (
    select id from vuon_nha_messages
    where farm_owner_id = p_owner
    order by at desc, seq desc
    offset 200
  );

  return v_row;
end;
$$;

revoke all on function vuon_nha_register(text, text, jsonb, bigint) from public, anon, authenticated;
revoke all on function vuon_nha_begin_login(uuid, bigint, int, bigint) from public, anon, authenticated;
revoke all on function vuon_nha_commit_visit(jsonb) from public, anon, authenticated;
revoke all on function vuon_nha_add_message(uuid, uuid, text, bigint) from public, anon, authenticated;
grant execute on function vuon_nha_register(text, text, jsonb, bigint) to service_role;
grant execute on function vuon_nha_begin_login(uuid, bigint, int, bigint) to service_role;
grant execute on function vuon_nha_commit_visit(jsonb) to service_role;
grant execute on function vuon_nha_add_message(uuid, uuid, text, bigint) to service_role;

-- Báo cho lớp API của Supabase biết có bảng và hàm mới.
notify pgrst, 'reload schema';
