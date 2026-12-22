-- Apply only after every running deployment stops reading and writing timeline_content_recruitment_groups.recruitment_type.
-- The column holds no value on any row (a forecast group's type, whose storage stopped), so dropping it loses no data.
ALTER TABLE timeline_content_recruitment_groups DROP COLUMN recruitment_type;
