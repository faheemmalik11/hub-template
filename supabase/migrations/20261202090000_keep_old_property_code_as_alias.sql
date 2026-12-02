begin;

CREATE OR REPLACE FUNCTION public.cascade_property_code_rename() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
begin
  -- Scoped to 'property' so a company or supplier alias that happens to share the string is untouched.
  update public.entity_aliases
     set entity_code = new.code
   where entity_type = 'property'
     and entity_code = old.code;

  -- documents.property_code is a denormalised copy of the code, with no foreign key behind it. Unlike
  -- the company cascade there is no id column on documents to disambiguate with, so every row holding
  -- the old code follows the rename. That is the correct reading: the code moved to this property,
  -- so references to it move too, and leaving them behind would point at a property that no longer
  -- exists under that name.
  update public.documents
     set property_code = new.code
   where property_code = old.code;

  insert into public.entity_aliases (entity_type, entity_code, alias, note)
  values ('property', new.code, old.code, 'kept from renaming ' || old.code || ' to ' || new.code)
  on conflict do nothing;

  return new;
end;
$$;

commit;
