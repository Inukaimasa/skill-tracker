-- Supabase Dashboard > SQL Editor で実行してください
alter table milestones
  add column if not exists calendar_event_id text;
