-- Public catalogue search (SPEC 9.4). SECURITY INVOKER: titles RLS decides visibility, so only published,
-- non-deleted titles are ever returned to anon/authenticated callers. Drafts never leak.
--
-- Matching: accent-insensitive prefix full-text ('simple' config, works for non-space scripts), substring match
-- on any translated title, pg_trgm similarity (typo tolerance), and genre / theme names in the caller's locale.

create or replace function public.search_catalog(
  q text,
  loc text default 'en',
  max_age public.age_rating default '16',
  lim int default 24
) returns table (
  id uuid,
  slug text,
  type public.content_type,
  title text,
  tagline text,
  year int,
  age_rating public.age_rating,
  is_free boolean,
  is_kids_safe boolean,
  score real
)
language plpgsql stable
set search_path = public, extensions
as $$
declare
  cleaned text;
  needle text;
  tsq tsquery;
begin
  cleaned := btrim(regexp_replace(coalesce(q, ''), '[^[:alnum:][:space:]]+', ' ', 'g'));
  if char_length(cleaned) < 2 then
    return;
  end if;
  needle := lower(extensions.unaccent(cleaned));

  begin
    tsq := to_tsquery('simple',
      (select string_agg(w || ':*', ' & ')
         from unnest(regexp_split_to_array(extensions.unaccent(cleaned), '\s+')) w
        where w <> ''));
  exception when others then
    tsq := null;
  end;

  return query
  with matches as (
    select t.id,
           greatest(
             case when tsq is not null and t.search_tsv @@ tsq then 0.6 else 0 end,
             coalesce((select max(
                         case when lower(extensions.unaccent(tr.title)) like needle || '%' then 0.95
                              when lower(extensions.unaccent(tr.title)) like '%' || needle || '%' then 0.8
                              else extensions.similarity(lower(extensions.unaccent(tr.title)), needle) end)
                        from public.title_translations tr where tr.title_id = t.id), 0),
             case when lower(extensions.unaccent(t.original_title)) like '%' || needle || '%' then 0.8 else 0 end,
             case when exists (
                    select 1 from public.title_genres tg
                      join public.genre_translations gt on gt.genre_id = tg.genre_id and gt.locale = loc
                     where tg.title_id = t.id and lower(extensions.unaccent(gt.name)) like needle || '%')
                  or exists (
                    select 1 from public.title_themes tt
                      join public.theme_translations tht on tht.theme_id = tt.theme_id and tht.locale = loc
                     where tt.title_id = t.id and lower(extensions.unaccent(tht.name)) like needle || '%')
                  then 0.5 else 0 end
           )::real as score
      from public.titles t
     where t.deleted_at is null
       and t.status = 'published'
       and t.age_rating <= max_age
  )
  select t.id, t.slug, t.type,
         coalesce(loct.title, ent.title, t.original_title) as title,
         coalesce(loct.tagline, ent.tagline) as tagline,
         t.year, t.age_rating, t.is_free, t.is_kids_safe, m.score
    from matches m
    join public.titles t on t.id = m.id
    left join public.title_translations loct on loct.title_id = t.id and loct.locale = loc
    left join public.title_translations ent on ent.title_id = t.id and ent.locale = 'en'
   where m.score >= 0.3
   order by m.score desc, t.featured_rank nulls last, title
   limit least(greatest(lim, 1), 60);
end $$;

revoke execute on function public.search_catalog(text, text, public.age_rating, int) from public;
grant execute on function public.search_catalog(text, text, public.age_rating, int) to anon, authenticated;
