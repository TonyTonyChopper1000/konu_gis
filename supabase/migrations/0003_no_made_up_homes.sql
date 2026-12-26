-- Made-up homes from the first versions are taken out, and a new listing counts as real unless it says otherwise.
delete from listings where is_demo;
alter table listings alter column is_demo set default false;
