-- CR-029: thống kê Arcade theo tài khoản (ADR 0020 mục 3): chơi từ lúc nào, số lần chơi, màn đã
-- phá, kỷ lục, số lần phá cùng bạn.
--
-- Ai ghi gì:
--   - Client (mọi phiên, kể cả khách ẩn danh): chỉ qua 3 RPC `arcade_record_play`,
--     `arcade_record_solve` (chơi một mình), `arcade_my_stats`, luôn trên dòng của chính mình
--     (auth.uid()). Web chỉ gọi khi máy đã có phiên, không tạo phiên khách chỉ để lưu thống kê.
--   - Game server (khoá secret = role service_role): `arcade_record_solve_server` khi một ván trong
--     phòng chơi chung phá xong, cho từng người có tài khoản trong phòng. anon/authenticated không
--     gọi được.
-- 2 bảng bật RLS và KHÔNG có policy: client không đọc/ghi thẳng được, chỉ qua RPC `security definer`.
--
-- Ý nghĩa số liệu:
--   - `first_played_at`: lúc dòng (người, game) được tạo = lần đầu gọi `arcade_record_play` hoặc lần
--     đầu ghi một lần phá xong (một mình hay chơi chung), tuỳ cái nào tới trước. Không đổi về sau.
--   - `last_played_at`: lần gọi `arcade_record_play` hoặc ghi phá xong gần nhất.
--   - `plays`: số lần gọi `arcade_record_play` (web gọi khi bắt đầu một ván). Ghi phá xong không
--     cộng `plays`.
--   - `solves`: MỌI lần phá xong (một mình + chơi chung); `coop_solves`: phần chơi chung trong đó.
--   - `best_time_ms`: thời gian nhỏ nhất của mọi lần phá xong màn đó, kể cả chơi chung.
--   - `total_play_ms`: cách tính ĐƠN GIẢN = tổng thời gian các lần PHÁ XONG. Ván bỏ dở không được
--     cộng, nên đây không phải tổng thời gian mở game.
-- Thời gian của `arcade_record_solve` do client tự báo, nên chỉ là số liệu cá nhân, KHÔNG dùng cho
-- bảng xếp hạng. Ghi phá xong không idempotent: gọi hai lần là cộng hai lần.
--
-- Kiểm tham số: id game / id màn dạng `^[a-z0-9-]{1,40}$` (không kiểm có thật: web bỏ id lạ khi
-- đọc); thời gian 1000 ms ≤ t ≤ 86400000 ms (24 giờ). Trần 64 game mỗi người và 1000 màn mỗi game
-- mỗi người, để một phiên không tạo được vô số dòng (Arcade thật còn rất xa mức này).
-- Hàm ghi khoá theo người (advisory lock trong transaction, cùng một khoá `arcade:<user_id>` cho mọi
-- hàm ghi): hai yêu cầu cùng lúc của một người chạy lần lượt, nên đếm trần không vượt.
-- "Xoá dữ liệu của tôi" xoá theo cascade (FK auth.users), không cần sửa `delete_my_data`.
--
-- Lỗi trả về (supabase-js: error.code / error.message): chưa có phiên → 28000; id / thời gian sai
-- → 22023; vượt trần → 'limit' (P0001). `arcade_record_solve_server` với người không còn (đã xoá
-- tài khoản) → không ghi gì, không lỗi.
--
-- Thứ tự triển khai: chạy file này TRƯỚC khi deploy game server mới (server gặp DB chưa có hàm thì
-- chỉ log cảnh báo, phòng vẫn chạy) và TRƯỚC khi deploy web mới (web gặp DB chưa có hàm thì chỉ lưu
-- tiến độ trên máy như cũ, không báo lỗi). Server và web cũ không gọi các hàm này.
-- Chạy như các file trước: SQL Editor (dán cả file) hoặc `supabase db push`.
-- Hướng dẫn chạy và kiểm tra: docs/03-guides/supabase-setup.md mục 12.

-- =====================================================================================
-- Bảng
-- =====================================================================================

-- Một dòng mỗi (người, game Arcade).
create table public.arcade_stats (
  user_id uuid not null references auth.users (id) on delete cascade,
  game_id text not null check (game_id ~ '^[a-z0-9-]{1,40}$'),
  first_played_at timestamptz not null default now(),
  last_played_at timestamptz not null default now(),
  plays integer not null default 0 check (plays >= 0),
  solves integer not null default 0 check (solves >= 0),
  coop_solves integer not null default 0 check (coop_solves >= 0),
  -- Tổng thời gian các lần phá xong (ms). bigint: int chỉ chứa được ~24 ngày.
  total_play_ms bigint not null default 0 check (total_play_ms >= 0),
  primary key (user_id, game_id),
  check (coop_solves <= solves)
);

comment on table public.arcade_stats is
  'Thống kê Arcade mỗi (người, game) (CR-029, ADR 0020). Chỉ đọc/ghi qua RPC arcade_*.';

-- Một dòng mỗi (người, game, màn) đã phá xong ít nhất một lần.
create table public.arcade_level_results (
  user_id uuid not null references auth.users (id) on delete cascade,
  game_id text not null check (game_id ~ '^[a-z0-9-]{1,40}$'),
  level_id text not null check (level_id ~ '^[a-z0-9-]{1,40}$'),
  best_time_ms integer not null check (best_time_ms between 1000 and 86400000),
  solves integer not null default 1 check (solves >= 1),
  coop_solves integer not null default 0 check (coop_solves >= 0),
  first_solved_at timestamptz not null default now(),
  last_solved_at timestamptz not null default now(),
  primary key (user_id, game_id, level_id),
  check (coop_solves <= solves),
  -- Luôn có dòng arcade_stats tương ứng (hàm ghi tạo nó trước); xoá dòng đó là xoá các màn theo.
  foreign key (user_id, game_id) references public.arcade_stats (user_id, game_id) on delete cascade
);

comment on table public.arcade_level_results is
  'Kết quả từng màn Arcade mỗi (người, game, màn) (CR-029, ADR 0020). Chỉ đọc/ghi qua RPC arcade_*.';

-- Không cần index thêm: PK (user_id, game_id[, level_id]) phục vụ mọi truy vấn (lọc theo người +
-- game) và xoá theo cascade.

-- =====================================================================================
-- RLS
-- =====================================================================================

-- Bật RLS, không tạo policy: anon/authenticated không đọc/ghi thẳng được.
alter table public.arcade_stats enable row level security;
alter table public.arcade_level_results enable row level security;

-- Chặn thêm một lớp ở mức quyền bảng (Supabase mặc định cấp mọi quyền cho anon/authenticated).
revoke all on table public.arcade_stats from anon, authenticated;
revoke all on table public.arcade_level_results from anon, authenticated;

-- =====================================================================================
-- Hàm nội bộ (không gọi được từ API; chỉ các RPC bên dưới gọi, chạy với quyền chủ hàm)
-- =====================================================================================

-- Khoá theo người (tới hết transaction) rồi kiểm trần 64 game: (người, game) chưa có dòng mà người
-- đó đã có 64 game → 'limit'. Gọi trước mọi lần ghi.
create or replace function public.arcade_lock_user_game(p_user uuid, p_game_id text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('arcade:' || p_user::text, 0));

  if not exists (
    select 1 from public.arcade_stats s
    where s.user_id = p_user and s.game_id = p_game_id
  ) and (select count(*) from public.arcade_stats s where s.user_id = p_user) >= 64 then
    raise exception 'limit' using errcode = 'P0001';
  end if;
end;
$$;

-- Ghi một lần phá xong màn `p_level_id` trong `p_time_ms` (p_coop = chơi chung): tạo dòng
-- arcade_stats nếu chưa có (đặt first_played_at), cộng solves / coop_solves / total_play_ms, giữ
-- best_time_ms nhỏ nhất. Màn mới khi game đó đã có 1000 màn → 'limit'.
create or replace function public.arcade_apply_solve(
  p_user uuid,
  p_game_id text,
  p_level_id text,
  p_time_ms int,
  p_coop boolean
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_coop int;
begin
  if p_user is null then
    raise exception 'p_user_id không hợp lệ' using errcode = '22023';
  end if;
  if p_game_id is null or p_game_id !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'p_game_id không hợp lệ' using errcode = '22023';
  end if;
  if p_level_id is null or p_level_id !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'p_level_id không hợp lệ' using errcode = '22023';
  end if;
  if p_time_ms is null or p_time_ms not between 1000 and 86400000 then
    raise exception 'p_time_ms phải từ 1000 tới 86400000' using errcode = '22023';
  end if;
  if p_coop is null then
    raise exception 'p_coop không hợp lệ' using errcode = '22023';
  end if;
  v_coop := case when p_coop then 1 else 0 end;

  perform public.arcade_lock_user_game(p_user, p_game_id);

  if not exists (
    select 1 from public.arcade_level_results l
    where l.user_id = p_user and l.game_id = p_game_id and l.level_id = p_level_id
  ) and (
    select count(*) from public.arcade_level_results l
    where l.user_id = p_user and l.game_id = p_game_id
  ) >= 1000 then
    raise exception 'limit' using errcode = 'P0001';
  end if;

  -- Dòng cha trước (FK của arcade_level_results).
  insert into public.arcade_stats as s (user_id, game_id, solves, coop_solves, total_play_ms)
  values (p_user, p_game_id, 1, v_coop, p_time_ms)
  on conflict (user_id, game_id) do update set
    solves = s.solves + 1,
    coop_solves = s.coop_solves + excluded.coop_solves,
    total_play_ms = s.total_play_ms + excluded.total_play_ms,
    last_played_at = now();

  insert into public.arcade_level_results as l
    (user_id, game_id, level_id, best_time_ms, solves, coop_solves)
  values (p_user, p_game_id, p_level_id, p_time_ms, 1, v_coop)
  on conflict (user_id, game_id, level_id) do update set
    best_time_ms = least(l.best_time_ms, excluded.best_time_ms),
    solves = l.solves + 1,
    coop_solves = l.coop_solves + excluded.coop_solves,
    last_solved_at = now();
end;
$$;

revoke execute on function public.arcade_lock_user_game(uuid, text) from public, anon, authenticated;
revoke execute on function public.arcade_apply_solve(uuid, text, text, int, boolean)
  from public, anon, authenticated;

-- =====================================================================================
-- RPC cho client (gọi bằng supabase.rpc). Cần phiên: khách ẩn danh cũng là role authenticated.
-- =====================================================================================

-- Bắt đầu một ván của game `p_game_id`: lần đầu thì tạo dòng (first_played_at = bây giờ, plays = 1),
-- các lần sau cộng plays và cập nhật last_played_at.
create or replace function public.arcade_record_play(p_game_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Cần đăng nhập' using errcode = '28000';
  end if;
  if p_game_id is null or p_game_id !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'p_game_id không hợp lệ' using errcode = '22023';
  end if;

  perform public.arcade_lock_user_game(v_uid, p_game_id);

  insert into public.arcade_stats as s (user_id, game_id, plays)
  values (v_uid, p_game_id, 1)
  on conflict (user_id, game_id) do update set
    plays = s.plays + 1,
    last_played_at = now();
end;
$$;

-- Chơi một mình phá xong màn `p_level_id` trong `p_time_ms` ms (client tự báo, xem đầu file).
create or replace function public.arcade_record_solve(
  p_game_id text,
  p_level_id text,
  p_time_ms int
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Cần đăng nhập' using errcode = '28000';
  end if;

  perform public.arcade_apply_solve(v_uid, p_game_id, p_level_id, p_time_ms, false);
end;
$$;

-- Thống kê của mình cho một game, JSON camelCase (web đọc ở apps/web/src/arcade/stats/):
-- { firstPlayedAt, lastPlayedAt, plays, solves, coopSolves, totalPlayMs,
--   levels: { <levelId>: { bestTimeMs, solves, coopSolves } } }.
-- Thời điểm là chuỗi ISO 8601. Chưa chơi bao giờ → firstPlayedAt / lastPlayedAt null, số 0,
-- levels {} (không trả null cả object).
create or replace function public.arcade_my_stats(p_game_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_stats public.arcade_stats;
begin
  if v_uid is null then
    raise exception 'Cần đăng nhập' using errcode = '28000';
  end if;
  if p_game_id is null or p_game_id !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'p_game_id không hợp lệ' using errcode = '22023';
  end if;

  -- Không có dòng → v_stats giữ null ở mọi trường.
  select * into v_stats
  from public.arcade_stats s
  where s.user_id = v_uid and s.game_id = p_game_id;

  return jsonb_build_object(
    'firstPlayedAt', v_stats.first_played_at,
    'lastPlayedAt', v_stats.last_played_at,
    'plays', coalesce(v_stats.plays, 0),
    'solves', coalesce(v_stats.solves, 0),
    'coopSolves', coalesce(v_stats.coop_solves, 0),
    'totalPlayMs', coalesce(v_stats.total_play_ms, 0),
    'levels', coalesce(
      (
        select jsonb_object_agg(
          l.level_id,
          jsonb_build_object(
            'bestTimeMs', l.best_time_ms,
            'solves', l.solves,
            'coopSolves', l.coop_solves
          )
        )
        from public.arcade_level_results l
        where l.user_id = v_uid and l.game_id = p_game_id
      ),
      '{}'::jsonb
    )
  );
end;
$$;

-- =====================================================================================
-- RPC cho game server (chỉ service_role)
-- =====================================================================================

-- Phòng chơi chung (apps/server/src/rooms/ArcadeRoom.ts) phá xong: ghi cho người `p_user_id` (đã
-- xác thực token khi vào phòng). Thời gian do server đo. `p_coop` mặc định true (cộng coop_solves);
-- server truyền false khi phòng chỉ còn một người lúc phá xong. Gọi theo ADR 0020 với 4 tham số
-- vẫn đúng. Người không còn (đã xoá tài khoản) → không ghi gì.
create or replace function public.arcade_record_solve_server(
  p_user_id uuid,
  p_game_id text,
  p_level_id text,
  p_time_ms int,
  p_coop boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null then
    raise exception 'p_user_id không hợp lệ' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    return;
  end if;

  perform public.arcade_apply_solve(p_user_id, p_game_id, p_level_id, p_time_ms, p_coop);
end;
$$;

-- =====================================================================================
-- Quyền gọi RPC. Supabase mặc định cấp EXECUTE cho anon/authenticated (và PUBLIC) nên phải
-- revoke riêng.
-- =====================================================================================

-- Chỉ game server (khoá secret).
revoke execute on function public.arcade_record_solve_server(uuid, text, text, int, boolean)
  from public, anon, authenticated;
grant execute on function public.arcade_record_solve_server(uuid, text, text, int, boolean)
  to service_role;

-- Mọi phiên (kể cả khách ẩn danh), không cho anon.
revoke execute on function public.arcade_record_play(text) from public, anon;
revoke execute on function public.arcade_record_solve(text, text, int) from public, anon;
revoke execute on function public.arcade_my_stats(text) from public, anon;

grant execute on function public.arcade_record_play(text) to authenticated;
grant execute on function public.arcade_record_solve(text, text, int) to authenticated;
grant execute on function public.arcade_my_stats(text) to authenticated;
