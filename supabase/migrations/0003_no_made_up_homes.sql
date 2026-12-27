-- Made-up homes from the first versions are taken out, and a new listing counts as real unless it says otherwise.
delete from konu.listings where is_demo;
alter table konu.listings alter column is_demo set default false;
