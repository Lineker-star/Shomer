-- Self-check used by tests and by the owner: lists public tables without row-level security and
-- public tables where the anonymous role holds write privileges. Both lists must be empty.
drop function if exists public.security_audit();
create function public.security_audit()
returns table (issue text, relation text)
language sql stable security definer set search_path = public, pg_catalog as $$
  select 'rls_disabled'::text, c.relname::text
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  union all
  select 'anon_can_write'::text, g.table_name::text
    from information_schema.role_table_grants g
   where g.table_schema = 'public' and g.grantee = 'anon'
     and g.privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE')
   group by g.table_name;
$$;
revoke all on function public.security_audit() from public, anon, authenticated;
grant execute on function public.security_audit() to service_role;
