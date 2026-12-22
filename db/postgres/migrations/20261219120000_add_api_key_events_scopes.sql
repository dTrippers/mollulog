-- scopes: the personal API key's scopes at the time of the event (issued, updated, revoked), so the data history shows
-- the permissions as they were then. Null on rows written before this column existed; the history falls back to the
-- key's current scopes for those.
ALTER TABLE api_key_events ADD COLUMN scopes text[];
