update storage.buckets
  set file_size_limit = 104857600
  where id in ('documents', 'outgoing-invoice-files');
