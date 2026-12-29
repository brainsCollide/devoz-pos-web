-- role pos_app dibuat oleh scripts/migrate.mjs (nologin, tanpa bypass RLS)
grant usage on schema public to pos_app;
grant select, insert, update on all tables in schema public to pos_app;
grant delete on recipes, product_groups, modifier_recipes to pos_app;
grant usage on all sequences in schema public to pos_app;
