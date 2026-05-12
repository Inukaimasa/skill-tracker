-- ============================================================
-- スキル成長トラッカー — Supabase スキーマ
-- Supabase Dashboard > SQL Editor で実行してください
-- ============================================================

-- 目標テーブル
create table if not exists goals (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  deadline date not null,
  category text not null,
  created_at timestamptz default now() not null
);

-- マイルストーンテーブル
create table if not exists milestones (
  id uuid default gen_random_uuid() primary key,
  goal_id uuid references goals(id) on delete cascade not null,
  week int not null,
  task text not null,
  is_completed boolean default false not null
);

-- 日次記録テーブル
create table if not exists daily_logs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  date date not null,
  description text not null,
  created_at timestamptz default now() not null
);

-- 案件テーブル
create table if not exists jobs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  requirements text not null,
  analysis text,
  created_at timestamptz default now() not null
);

-- ============================================================
-- Row Level Security（自分のデータだけ見える設定）
-- ============================================================
alter table goals enable row level security;
alter table milestones enable row level security;
alter table daily_logs enable row level security;
alter table jobs enable row level security;

-- goals ポリシー
create policy "users can manage own goals"
  on goals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- milestones ポリシー（goal の所有者のみ）
create policy "users can manage own milestones"
  on milestones for all
  using (
    exists (
      select 1 from goals
      where goals.id = milestones.goal_id
        and goals.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from goals
      where goals.id = milestones.goal_id
        and goals.user_id = auth.uid()
    )
  );

-- daily_logs ポリシー
create policy "users can manage own daily_logs"
  on daily_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- jobs ポリシー
create policy "users can manage own jobs"
  on jobs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
