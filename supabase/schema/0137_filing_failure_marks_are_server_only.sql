begin;

revoke execute on function public.mark_sharepoint_filing_failed(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.mark_sharepoint_filing_resolved(uuid, text) from public, anon, authenticated;

commit;
