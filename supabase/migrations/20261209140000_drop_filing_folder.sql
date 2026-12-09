-- filing_folder (companies, properties) is hub-template-only: absent from book-keeping's own
-- native schema, never read by any Python source there, and never bridged to filing_binding
-- (the column the pipeline actually reads for the company_library filing-target strategy). Zero
-- consumers confirmed in both repos. filing_binding is untouched -- it is real, book-keeping-native
-- data. See the book-keeping-integration skill's "same word, different feature" section.

begin;

alter table public.companies
    drop constraint if exists companies_filing_folder_shape;

alter table public.companies
    drop column if exists filing_folder;

alter table public.properties
    drop constraint if exists properties_filing_folder_shape;

alter table public.properties
    drop column if exists filing_folder;

commit;
