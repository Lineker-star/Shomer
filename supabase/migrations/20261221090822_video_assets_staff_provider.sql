-- Staff uploads land in the private staff-masters bucket until the media worker ingests them.
alter table public.video_assets drop constraint video_assets_provider_check;
alter table public.video_assets
  add constraint video_assets_provider_check check (provider in ('r2hls','bunny','mux','mock','staff-upload'));
