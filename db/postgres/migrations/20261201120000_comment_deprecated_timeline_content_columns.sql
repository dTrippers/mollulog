-- Marks the timeline_contents columns that no code reads or writes any more. They keep their values; nothing clears
-- or drops them. May be applied before or after the deploy that stops naming them.
COMMENT ON COLUMN timeline_contents.recruitment_group_uid IS
  'Deprecated: no code reads or writes this column. A timeline content''s confirmed recruitment group is the recruitment_group_uid of its timeline_content_recruitment_groups row.';
COMMENT ON COLUMN timeline_contents.recruitment_student_uids IS
  'Deprecated: no code reads or writes this column. A timeline content''s student scope is the student_uids of its timeline_content_recruitment_groups row.';
COMMENT ON COLUMN timeline_contents.synced_at IS
  'Deprecated: no code reads or writes this column.';
COMMENT ON COLUMN timeline_contents.raid_type IS
  'Deprecated: no code reads or writes this column. A raid row names its JP season by content_uid, the uid of BAQL''s JP raid schedule.';
COMMENT ON COLUMN timeline_contents.jp_raid_season_index IS
  'Deprecated: no code reads or writes this column. A raid row names its JP season by content_uid, the uid of BAQL''s JP raid schedule.';
