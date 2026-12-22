ALTER TABLE ocr_jobs
  ADD COLUMN input_source text NOT NULL DEFAULT 'upload';
