-- The JP recruitment banners a forecast recruitment period (a row without recruitment_group_uid) names, as BAQL
-- recruitment_banners.uid values of region jp, in the order shown. The period's featured students, their recruitment
-- types and 신규/복각 are read from these banners in BAQL; nothing about them is stored here. Null on a confirmed row.
ALTER TABLE timeline_content_recruitment_groups ADD COLUMN jp_recruitment_banner_uids text[];
