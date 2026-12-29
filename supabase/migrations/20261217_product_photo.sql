-- Add an optional photo to a shelf line.
-- Stored as a data URL or image URL; null means no photo.

alter table public.products
  add column if not exists photo text;

comment on column public.products.photo is 'Optional product photo (data URL or image URL).';