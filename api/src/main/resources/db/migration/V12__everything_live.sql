-- Nothing waits for approval any more: every existing draft goes live, and new content starts live.
-- 'DRAFT' stays a legal value for a page an admin hides on purpose.
update topic   set status = 'PUBLISHED' where status = 'DRAFT';
update project set status = 'PUBLISHED' where status = 'DRAFT';
update entry   set status = 'PUBLISHED' where status = 'DRAFT';

alter table topic   alter column status set default 'PUBLISHED';
alter table project alter column status set default 'PUBLISHED';
alter table entry   alter column status set default 'PUBLISHED';

-- The human-review flag is gone. The column is no longer written; it stays, nullable, so the previous
-- release can still read lessons while a deploy swaps containers.
alter table track_lesson alter column review drop not null;
