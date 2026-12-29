-- DayEnd database, version 6: the sample food uses the new 3D pictures.

begin;

update public.sample_items set image_url = replace(image_url, '.svg', '.webp');
update public.listings set image_url = replace(image_url, '.svg', '.webp') where image_url like '/samples/%.svg';

commit;
