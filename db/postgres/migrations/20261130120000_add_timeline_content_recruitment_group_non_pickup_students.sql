-- The students the period of a row shows as "픽업 외 모집 가능": students of the period's pool that are not featured,
-- as BAQL student uids, in the order shown. It is MolluLog's choice, not a fact of the game, so it is stored on the
-- period row, a forecast group or a confirmed group alike. Null means the period shows none. A listed student is shown
-- with the period's recruitment type, as a rerun.
ALTER TABLE timeline_content_recruitment_groups ADD COLUMN non_pickup_student_uids text[];
