-- A timeline content row with a content uid links to one BAQL record, and no two rows may link to the same one. The
-- link follows the reading rule of each type (`@dtrippers/mollulog-sdk`, timeline dates): an event links to the
-- schedule of its run type, a mini event to the schedule of its occurrence (a null occurrence equals another null), and
-- every other type by its content uid alone. A pickup links through its recruitment groups and forecast periods, not
-- its content uid, and is not covered; neither is a row without a content uid.
CREATE UNIQUE INDEX timeline_contents_content_run_uidx
  ON timeline_contents (
    content_type,
    content_uid,
    (CASE WHEN content_type = 'event' THEN run_type END),
    (CASE WHEN content_type = 'mini_event' THEN occurrence END)
  ) NULLS NOT DISTINCT
  WHERE content_uid IS NOT NULL AND content_type <> 'pickup';
