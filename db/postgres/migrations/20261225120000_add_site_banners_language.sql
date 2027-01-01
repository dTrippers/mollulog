-- language: the site language whose pages show the banner. Every banner written before this column is Korean.
ALTER TABLE site_banners ADD COLUMN language text NOT NULL DEFAULT 'ko';
