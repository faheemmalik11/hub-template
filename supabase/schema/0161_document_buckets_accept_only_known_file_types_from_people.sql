-- People upload straight to storage with their own login. The pipeline uses the service key and keeps its own file types.

begin;

drop policy if exists documents_bucket_write on storage.objects;
create policy documents_bucket_write on storage.objects
    for insert to authenticated
    with check (
        bucket_id = 'documents'
        and public.may_write('documents.write')
        and lower(name) ~ '\.(pdf|jpe?g|png|xml|txt)$'
    );

drop policy if exists outgoing_invoice_files_bucket_write on storage.objects;
create policy outgoing_invoice_files_bucket_write on storage.objects
    for insert to authenticated
    with check (
        bucket_id = 'outgoing-invoice-files'
        and public.may_write('documents.write')
        and lower(name) ~ '\.(pdf|jpe?g|png|xml)$'
    );

commit;
