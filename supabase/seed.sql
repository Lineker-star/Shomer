-- =====================================================================================================
-- SHOMER demo seed (SPEC 22.1). Everything here is FICTIONAL and flagged is_demo = true.
-- No real titles, people, ratings, reviews or images. Translations other than the original language
-- are flagged source = 'machine' (draft) until a human reviews them. Prices are PLACEHOLDERS for the owner.
-- Runs as the database owner (auth.uid() is null), so publishing still passes through the DB guards:
-- every title needs approved rights + a ready video (mock provider) before it can become 'published'.
-- =====================================================================================================

-- ---------------------------------------------------------------- reference data
insert into public.countries (code, name, region) values
  ('CM','Cameroon','Central Africa'), ('NG','Nigeria','West Africa'), ('GH','Ghana','West Africa'),
  ('KE','Kenya','East Africa'), ('ZA','South Africa','Southern Africa'), ('CD','DR Congo','Central Africa'),
  ('BR','Brazil','South America'), ('CO','Colombia','South America'), ('DE','Germany','Europe'),
  ('GB','United Kingdom','Europe'), ('KR','South Korea','Asia'), ('IN','India','Asia'),
  ('PH','Philippines','Asia'), ('US','United States','North America'), ('FR','France','Europe')
on conflict do nothing;

insert into public.languages (code, english_name, native_name, dir) values
  ('en','English','English','ltr'), ('fr','French','Français','ltr'), ('ar','Arabic','العربية','rtl'),
  ('es','Spanish','Español','ltr'), ('pt','Portuguese','Português','ltr'), ('de','German','Deutsch','ltr'),
  ('ru','Russian','Русский','ltr'), ('zh-Hans','Chinese (Simplified)','简体中文','ltr'),
  ('zh-Hant','Chinese (Traditional)','繁體中文','ltr'), ('sw','Swahili','Kiswahili','ltr'),
  ('hi','Hindi','हिन्दी','ltr'), ('it','Italian','Italiano','ltr'), ('ko','Korean','한국어','ltr'),
  ('ja','Japanese','日本語','ltr'), ('ln','Lingala','Lingála','ltr'), ('pcm','Pidgin (Cameroon/Nigeria)','Pidgin','ltr')
on conflict do nothing;

insert into public.genres (slug, sort) values
  ('drama',10), ('family',20), ('adventure',30), ('bible-stories',40), ('documentary',50), ('testimony',60),
  ('animation',70), ('worship',80), ('praise',90), ('gospel',100), ('choir',110), ('hymns',120),
  ('live',130), ('acoustic',140), ('kids-worship',150), ('teaching',160)
on conflict do nothing;

insert into public.genre_translations (genre_id, locale, name)
select g.id, l.locale, case l.locale when 'en' then v.en else v.fr end
from (values
  ('drama','Drama','Drame'), ('family','Family','Famille'), ('adventure','Adventure','Aventure'),
  ('bible-stories','Bible stories','Histoires bibliques'), ('documentary','Documentary','Documentaire'),
  ('testimony','Testimony','Témoignage'), ('animation','Animation','Animation'), ('worship','Worship','Louange et adoration'),
  ('praise','Praise','Louange'), ('gospel','Gospel','Gospel'), ('choir','Choir','Chorale'), ('hymns','Hymns','Cantiques'),
  ('live','Live session','Session live'), ('acoustic','Acoustic','Acoustique'),
  ('kids-worship','Kids worship','Louange pour enfants'), ('teaching','Teaching','Enseignement')
) v(slug, en, fr)
join public.genres g on g.slug = v.slug
cross join (values ('en'),('fr')) l(locale)
on conflict do nothing;

insert into public.themes (slug, sort) values
  ('forgiveness',10), ('family',20), ('faith',30), ('hope',40), ('courage',50), ('gratitude',60), ('community',70)
on conflict do nothing;

insert into public.theme_translations (theme_id, locale, name)
select t.id, l.locale, case l.locale when 'en' then v.en else v.fr end
from (values
  ('forgiveness','Forgiveness','Pardon'), ('family','Family','Famille'), ('faith','Faith','Foi'),
  ('hope','Hope','Espérance'), ('courage','Courage','Courage'), ('gratitude','Gratitude','Gratitude'),
  ('community','Community','Communauté')
) v(slug, en, fr)
join public.themes t on t.slug = v.slug
cross join (values ('en'),('fr')) l(locale)
on conflict do nothing;

-- ---------------------------------------------------------------- plans (PLACEHOLDER prices, owner must confirm)
insert into public.plans (code, name, description, max_profiles, max_streams, max_quality, max_downloads, includes_kids, sort) values
  ('free', 'Free', 'Free titles and free kids titles. Demo plan.', 1, 1, '480p', 0, true, 10),
  ('standard', 'Standard', 'Demo plan - owner must confirm.', 2, 1, '720p', 5, true, 20),
  ('family', 'Family', 'Demo plan - owner must confirm.', 5, 3, '1080p', 20, true, 30)
on conflict do nothing;

insert into public.plan_prices (plan_id, currency, interval, amount_minor, is_placeholder)
select p.id, v.currency, 'month', v.amount, true
from (values
  ('free','XAF',0), ('free','EUR',0), ('free','USD',0),
  ('standard','XAF',2000), ('standard','EUR',399), ('standard','USD',499),
  ('family','XAF',4000), ('family','EUR',699), ('family','USD',799)
) v(code, currency, amount)
join public.plans p on p.code = v.code
on conflict do nothing;

-- ---------------------------------------------------------------- helper functions (dropped at the end)
create function public._seed_title(
  p_slug text, p_type public.content_type, p_original text, p_locale text, p_year int, p_dur int,
  p_age public.age_rating, p_genres text[], p_themes text[], p_countries text[],
  p_en text, p_en_tag text, p_en_syn text, p_fr text, p_fr_tag text, p_fr_syn text,
  p_free boolean default false
) returns uuid language plpgsql as $$
declare
  tid uuid;
  kids boolean := p_type in ('kids_film','kids_series');
begin
  insert into public.titles (type, slug, original_title, original_locale, year, duration_s, age_rating, is_kids_safe,
                             kids_review_status, is_free, is_demo, advisories)
  values (p_type, p_slug, p_original, p_locale, p_year, p_dur, p_age, kids,
          case when kids then 'approved'::public.kids_review_status else 'none'::public.kids_review_status end,
          p_free, true, '{}')
  returning id into tid;

  insert into public.title_translations (title_id, locale, title, tagline, synopsis, source) values
    (tid, 'en', p_en, p_en_tag, 'DEMO - fictional title. ' || p_en_syn,
       (case when p_locale = 'en' then 'original' else 'machine' end)::public.translation_source),
    (tid, 'fr', p_fr, p_fr_tag, 'DEMO - titre fictif. ' || p_fr_syn,
       (case when p_locale = 'fr' then 'original' else 'machine' end)::public.translation_source);

  insert into public.title_genres (title_id, genre_id) select tid, g.id from public.genres g where g.slug = any (p_genres);
  insert into public.title_themes (title_id, theme_id) select tid, t.id from public.themes t where t.slug = any (p_themes);
  insert into public.title_countries (title_id, country_code) select tid, c from unnest(p_countries) c;
  insert into public.title_audio_tracks (title_id, locale, is_original) values (tid, p_locale, true);

  insert into public.rights_records (title_id, holder, contract_ref, evidence_path, allow_stream, allow_download, allow_trailer,
                                     allow_audio_only, allow_kids, territories_mode, territories, starts_at, status, notes)
  values (tid, 'Demo Rights Holder Ltd', 'DEMO-' || p_slug, 'demo/no-evidence.txt', true, true, true,
          p_type = 'music_video', kids, 'worldwide_except', '{}', now() - interval '1 day', 'approved',
          'Fictional demo record. Not a real licence.');

  insert into public.access_rules (title_id, requirement)
  values (tid, case when p_free then 'free'::public.access_requirement else 'plan'::public.access_requirement end);

  if p_type not in ('series','kids_series') then
    insert into public.video_assets (title_id, kind, provider, provider_asset_id, status, duration_s)
    values (tid, 'main', 'mock', 'mock-' || p_slug, 'ready', p_dur);
  end if;
  return tid;
end $$;

create function public._seed_episode(p_season uuid, p_n int, p_en text, p_fr text, p_dur int, p_slug text)
returns void language plpgsql as $$
declare eid uuid;
begin
  insert into public.episodes (season_id, number, duration_s, intro_start_s, intro_end_s, credits_start_s)
  values (p_season, p_n, p_dur, 5, 35, p_dur - 60) returning id into eid;
  insert into public.episode_translations (episode_id, locale, title, synopsis, source) values
    (eid, 'en', p_en, 'DEMO - fictional episode.', 'original'),
    (eid, 'fr', p_fr, 'DEMO - épisode fictif.', 'machine');
  insert into public.video_assets (episode_id, kind, provider, provider_asset_id, status, duration_s)
  values (eid, 'main', 'mock', 'mock-' || p_slug || '-' || left(eid::text, 8), 'ready', p_dur);
end $$;

-- ---------------------------------------------------------------- artists
insert into public.artists (slug, kind, name, country_code, is_demo) values
  ('demo-coro-esperanza', 'choir', 'Coro Esperanza (demo)', 'CO', true),
  ('demo-lamp-bearers', 'band', 'Adaeze and the Lamp Bearers (demo)', 'NG', true),
  ('demo-nordlicht-kammerchor', 'choir', 'Nordlicht Kammerchor (demo)', 'DE', true),
  ('demo-seoul-lantern-worship', 'band', 'Seoul Lantern Worship (demo)', 'KR', true);

insert into public.artist_translations (artist_id, locale, name, bio, source)
select a.id, v.locale, a.name, v.bio,
       (case when v.locale = 'en' then 'original' else 'machine' end)::public.translation_source
from public.artists a
cross join (values
  ('en', 'A fictional demo ensemble used to test the music experience.'),
  ('fr', 'Un ensemble fictif de démonstration pour tester l''expérience musicale.')
) v(locale, bio)
where a.is_demo;

-- ---------------------------------------------------------------- titles
do $$
declare
  t uuid; s uuid; season uuid; a uuid;
begin
  -- Films: 3 African settings
  t := public._seed_title('demo-the-lantern-road','film','La Route de la Lanterne','fr',2024,5880,'10',
    array['drama','family'], array['forgiveness','hope'], array['CM'],
    'The Lantern Road','A village road, a lost brother, a light that stays on',
    'A fictional drama set in rural Cameroon about a family learning to forgive after years of silence.',
    'La Route de la Lanterne','Une route de village, un frère perdu, une lumière qui reste allumée',
    'Un drame fictif dans le Cameroun rural : une famille apprend à pardonner après des années de silence.', true);
  insert into public.title_translations (title_id, locale, title, tagline, synopsis, source) values
    (t,'ar','طريق الفانوس','طريق قرية وأخ مفقود ونور لا ينطفئ','عرض تجريبي - عمل خيالي عن عائلة تتعلّم المغفرة.','machine'),
    (t,'es','El Camino de la Linterna','Un camino, un hermano perdido, una luz que sigue encendida','DEMO - drama ficticio sobre una familia que aprende a perdonar.','machine'),
    (t,'zh-Hans','灯笼之路','一条乡间小路，一位失散的兄弟，一盏不灭的灯','演示内容 - 虚构的剧情片，讲述一个家庭学会宽恕。','machine');

  t := public._seed_title('demo-harvest-of-grace','film','Harvest of Grace','en',2023,5400,'all',
    array['family','drama'], array['gratitude','community'], array['NG'],
    'Harvest of Grace','Gratitude grows where neighbours gather',
    'A fictional family film about a farming community that shares an unexpected harvest.',
    'Moisson de grâce','La gratitude grandit là où les voisins se réunissent',
    'Un film familial fictif sur une communauté agricole qui partage une récolte inattendue.');
  insert into public.title_translations (title_id, locale, title, tagline, synopsis, source) values
    (t,'ar','حصاد النعمة','يكبر الشكر حيث يجتمع الجيران','عرض تجريبي - فيلم عائلي خيالي عن مجتمع زراعي.','machine'),
    (t,'es','Cosecha de gracia','La gratitud crece donde se reúnen los vecinos','DEMO - película familiar ficticia sobre una comunidad agrícola.','machine'),
    (t,'zh-Hans','恩典的丰收','感恩在邻里相聚之处生长','演示内容 - 虚构的家庭电影，讲述一个农耕社区。','machine');

  perform public._seed_title('demo-river-of-return','film','La Rivière du Retour','fr',2022,6300,'13',
    array['drama','testimony'], array['faith','courage'], array['CD'],
    'The River of Return','He left the river to find himself. It was waiting.',
    'A fictional story of a young man who returns to his river village and to his faith.',
    'La Rivière du Retour','Il a quitté le fleuve pour se trouver. Le fleuve l''attendait.',
    'Une histoire fictive : un jeune homme revient dans son village du fleuve et vers sa foi.');

  -- Films: 3 other continents
  perform public._seed_title('demo-el-vigia-del-valle','film','El Vigía del Valle','es',2024,5700,'10',
    array['drama','adventure'], array['courage','community'], array['CO'],
    'The Watchman of the Valley','One night watch that changed a whole valley',
    'A fictional adventure in the Colombian highlands about a watchman who protects his village.',
    'Le Veilleur de la vallée','Une veille de nuit qui a changé toute une vallée',
    'Une aventure fictive dans les Andes colombiennes : un veilleur protège son village.');

  t := public._seed_title('demo-cathedral-in-the-snow','film','Die Kathedrale im Schnee','de',2021,5100,'7',
    array['family','drama'], array['hope','family'], array['DE'],
    'Cathedral in the Snow','Winter makes room for light',
    'A fictional winter story about a choir that rebuilds hope in a small German town.',
    'La Cathédrale sous la neige','L''hiver fait place à la lumière',
    'Une histoire d''hiver fictive : une chorale rend l''espérance à une petite ville allemande.');
  insert into public.title_translations (title_id, locale, title, tagline, synopsis, source) values
    (t,'ar','الكاتدرائية في الثلج','الشتاء يفسح مكانًا للنور','عرض تجريبي - قصة شتوية خيالية عن جوقة تعيد الأمل.','machine'),
    (t,'es','La catedral en la nieve','El invierno deja espacio a la luz','DEMO - historia invernal ficticia sobre un coro que devuelve la esperanza.','machine'),
    (t,'zh-Hans','雪中的大教堂','冬天为光留出空间','演示内容 - 虚构的冬日故事，讲述一个合唱团重燃希望。','machine');

  perform public._seed_title('demo-the-lamp-of-busan','film','부산의 등불','ko',2023,5520,'10',
    array['drama','testimony'], array['faith','forgiveness'], array['KR'],
    'The Lamp of Busan','A harbour lamp, a long-kept promise',
    'A fictional harbour-city drama about a promise kept across thirty years.',
    'La Lampe de Busan','Une lampe de port, une promesse tenue',
    'Un drame portuaire fictif : une promesse tenue pendant trente ans.');

  -- Documentaries (2)
  perform public._seed_title('demo-voices-of-the-harbour','documentary','Voices of the Harbour','en',2023,3000,'all',
    array['documentary','testimony'], array['gratitude','community'], array['CM'],
    'Voices of the Harbour','Ordinary people, quiet faith',
    'A fictional documentary format sample about dock workers and their weekly prayer meeting.',
    'Voix du port','Des gens simples, une foi discrète',
    'Un documentaire fictif sur des dockers et leur rencontre de prière hebdomadaire.');
  perform public._seed_title('demo-walking-the-old-roads','documentary','Walking the Old Roads','en',2022,3300,'all',
    array['documentary','teaching'], array['faith','hope'], array['KE'],
    'Walking the Old Roads','A pilgrimage through stories',
    'A fictional documentary sample following a teacher on a walking pilgrimage.',
    'Sur les anciens chemins','Un pèlerinage à travers des histoires',
    'Un documentaire fictif qui suit un enseignant lors d''un pèlerinage à pied.');

  -- Drama series: 2 seasons x 3 episodes
  s := public._seed_title('demo-beyond-the-gate','series','Beyond the Gate','en',2024,null,'13',
    array['drama'], array['faith','family'], array['KE'],
    'Beyond the Gate','Two families, one neighbourhood, many doors',
    'A fictional drama series about two neighbouring families in Nairobi.',
    'Au-delà du portail','Deux familles, un quartier, beaucoup de portes',
    'Une série dramatique fictive sur deux familles voisines à Nairobi.');
  for i in 1..2 loop
    insert into public.series_seasons (series_title_id, number) values (s, i) returning id into season;
    for j in 1..3 loop
      perform public._seed_episode(season, j, 'Season ' || i || ' - Episode ' || j, 'Saison ' || i || ' - Épisode ' || j, 1500, 'beyond-the-gate');
    end loop;
  end loop;

  -- Kids cartoon series: 1 season x 4 episodes
  s := public._seed_title('demo-pip-the-little-lamp','kids_series','Pip the Little Lamp','en',2024,null,'all',
    array['animation','kids-worship','bible-stories'], array['courage','gratitude'], array['ZA'],
    'Pip the Little Lamp','A tiny lamp with a big heart',
    'A fictional animated series about a little lamp who learns to shine kindly.',
    'Pip, la petite lampe','Une petite lampe au grand cœur',
    'Une série animée fictive : une petite lampe apprend à briller avec bonté.', true);
  insert into public.series_seasons (series_title_id, number) values (s, 1) returning id into season;
  for j in 1..4 loop
    perform public._seed_episode(season, j, 'Pip, part ' || j, 'Pip, partie ' || j, 600, 'pip');
  end loop;

  -- Music videos: 8 from 4 fictional artists
  select id into a from public.artists where slug = 'demo-lamp-bearers';
  t := public._seed_title('demo-mv-light-in-the-compound','music_video','Light in the Compound','en',2024,240,'all',
    array['praise','gospel'], array['gratitude'], array['NG'],
    'Light in the Compound','Afrobeat praise (demo)','A fictional demo music video.',
    'Lumière dans la cour','Louange afrobeat (démo)','Un clip de démonstration fictif.');
  insert into public.title_credits (title_id, artist_id, role) values (t, a, 'performer');
  t := public._seed_title('demo-mv-we-will-not-be-moved','music_video','We Will Not Be Moved','en',2023,265,'all',
    array['gospel','live'], array['courage'], array['NG'],
    'We Will Not Be Moved','Live gospel session (demo)','A fictional demo music video.',
    'Nous ne serons pas ébranlés','Session gospel live (démo)','Un clip de démonstration fictif.');
  insert into public.title_credits (title_id, artist_id, role) values (t, a, 'performer');

  select id into a from public.artists where slug = 'demo-coro-esperanza';
  t := public._seed_title('demo-mv-aleluya-del-valle','music_video','Aleluya del Valle','es',2024,230,'all',
    array['choir','praise'], array['hope'], array['CO'],
    'Valley Hallelujah','Latin choir praise (demo)','A fictional demo music video.',
    'Alléluia de la vallée','Chorale latine (démo)','Un clip de démonstration fictif.');
  insert into public.title_credits (title_id, artist_id, role) values (t, a, 'performer');
  t := public._seed_title('demo-mv-luz-que-no-se-apaga','music_video','Luz que no se apaga','es',2022,255,'all',
    array['worship','acoustic'], array['faith'], array['CO'],
    'A Light That Never Fades','Acoustic worship (demo)','A fictional demo music video.',
    'Une lumière qui ne s''éteint pas','Adoration acoustique (démo)','Un clip de démonstration fictif.');
  insert into public.title_credits (title_id, artist_id, role) values (t, a, 'performer');

  select id into a from public.artists where slug = 'demo-nordlicht-kammerchor';
  t := public._seed_title('demo-mv-abendlied','music_video','Abendlied','de',2023,280,'all',
    array['hymns','choir'], array['gratitude'], array['DE'],
    'Evening Song','Chamber choir hymn (demo)','A fictional demo music video.',
    'Chant du soir','Cantique de chambre (démo)','Un clip de démonstration fictif.');
  insert into public.title_credits (title_id, artist_id, role) values (t, a, 'performer');
  t := public._seed_title('demo-mv-licht-im-winter','music_video','Licht im Winter','de',2021,245,'all',
    array['hymns','live'], array['hope'], array['DE'],
    'Light in Winter','Live choir session (demo)','A fictional demo music video.',
    'Lumière en hiver','Session live de chorale (démo)','Un clip de démonstration fictif.');
  insert into public.title_credits (title_id, artist_id, role) values (t, a, 'performer');

  select id into a from public.artists where slug = 'demo-seoul-lantern-worship';
  t := public._seed_title('demo-mv-lantern-hymn','music_video','등불의 노래','ko',2024,250,'all',
    array['worship','praise'], array['faith'], array['KR'],
    'Lantern Hymn','Contemporary worship (demo)','A fictional demo music video.',
    'Hymne de la lanterne','Adoration contemporaine (démo)','Un clip de démonstration fictif.');
  insert into public.title_credits (title_id, artist_id, role) values (t, a, 'performer');
  t := public._seed_title('demo-mv-morning-prayer','music_video','아침 기도','ko',2023,235,'all',
    array['worship','acoustic'], array['hope'], array['KR'],
    'Morning Prayer','Acoustic worship (demo)','A fictional demo music video.',
    'Prière du matin','Adoration acoustique (démo)','Un clip de démonstration fictif.');
  insert into public.title_credits (title_id, artist_id, role) values (t, a, 'performer');
end $$;

-- ---------------------------------------------------------------- publish (goes through the DB publishing guard)
update public.titles set status = 'published' where is_demo and status = 'draft';
update public.episodes e set status = 'published'
  where exists (select 1 from public.series_seasons s join public.titles t on t.id = s.series_title_id
                where s.id = e.season_id and t.is_demo);

-- ---------------------------------------------------------------- collections
insert into public.collections (slug, kind, sort, is_published, is_demo) values
  ('demo-new-releases', 'editorial', 10, true, true),
  ('demo-from-africa', 'editorial', 20, true, true),
  ('demo-worship-nights', 'editorial', 30, true, true);

insert into public.collection_translations (collection_id, locale, name, description)
select c.id, v.locale, v.name, 'DEMO'
from public.collections c
join (values
  ('demo-new-releases','en','New releases'), ('demo-new-releases','fr','Nouveautés'),
  ('demo-from-africa','en','From Africa'), ('demo-from-africa','fr','D''Afrique'),
  ('demo-worship-nights','en','Worship nights'), ('demo-worship-nights','fr','Soirées de louange')
) v(slug, locale, name) on v.slug = c.slug;

insert into public.collection_items (collection_id, title_id, sort)
select c.id, t.id, (row_number() over (partition by c.id order by t.slug))::int
from public.collections c
join public.titles t on t.is_demo and (
     (c.slug = 'demo-new-releases' and t.year >= 2024)
  or (c.slug = 'demo-from-africa' and exists (select 1 from public.title_countries tc
                                              join public.countries co on co.code = tc.country_code
                                              where tc.title_id = t.id and co.region like '%Africa'))
  or (c.slug = 'demo-worship-nights' and t.type = 'music_video'))
where c.is_demo;

-- ---------------------------------------------------------------- dev voucher batch (codes for local testing only)
with plan as (select id from public.plans where code = 'standard'),
     batch as (
       insert into public.voucher_batches (name, distributor, plan_id, duration_days, is_dev)
       select 'DEV demo vouchers', 'local testing', id, 30, true from plan returning id)
insert into public.vouchers (batch_id, code_hash)
select batch.id, encode(extensions.digest(c.code, 'sha256'), 'hex')
from batch cross join (values ('SHMR-DEMA-2223'), ('SHMR-DEMB-3334'), ('SHMR-DEMC-4445')) c(code);

-- ---------------------------------------------------------------- cleanup helpers
drop function public._seed_title(text, public.content_type, text, text, int, int, public.age_rating, text[], text[], text[], text, text, text, text, text, text, boolean);
drop function public._seed_episode(uuid, int, text, text, int, text);
