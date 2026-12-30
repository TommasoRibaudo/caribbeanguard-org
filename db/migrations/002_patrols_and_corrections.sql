-- Patrol hours typed by a guard, and corrections made by the core team.
-- Nothing is erased: a removed patrol keeps its row, a corrected report keeps
-- its original in raw_reports and its earlier values in event_log.
alter table shifts add column member_id  bigint references members;
alter table shifts add column removed_at timestamptz;
alter table shifts add column removed_by bigint references members;
create index shifts_when on shifts (started_at desc) where removed_at is null;
create index shifts_member on shifts (member_id);
create index shifts_remover on shifts (removed_by);

alter table events add column edited_at timestamptz;   -- set: importing again leaves this row's words alone
