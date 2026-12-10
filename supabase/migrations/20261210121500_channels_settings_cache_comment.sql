begin;

comment on column public.channels.settings is
    'Provider-specific config, free-form per provider -- including filing_destination/'
    'filing_account/filing_account_kind/filing_site_url, which are a DISPLAY CACHE ONLY so the '
    'picker UI can redraw a chosen SharePoint site without a live Graph call on every page load. '
    'book-keeping''s own filing_targets.py::channel_root() never reads this column at all -- the '
    'real filing destination is channel_folders.external_id (role = ''filed''). Do not treat these '
    'keys as configuration; they can drift from the real binding if ever written out of step with it.';

commit;
