-- approximate_score: the score a raid video's title or description states only in an abbreviated form ("2609.7",
-- "4000万", "5292+", "52912", "40.001M"), as the classifier chose it and the code scaled it; null when the video has
-- an exact score, or no abbreviated score possible for the raid. score keeps only a score written out in full. The
-- page filters and sorts by score, or by approximate_score when score is null.
ALTER TABLE raid_videos ADD COLUMN approximate_score bigint;
