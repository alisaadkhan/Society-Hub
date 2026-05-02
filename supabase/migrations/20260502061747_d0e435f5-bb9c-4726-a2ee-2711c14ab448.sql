
-- Replace the broad public read with an authenticated-only policy on the new bucket.
DROP POLICY IF EXISTS "society-assets read" ON storage.objects;
CREATE POLICY "society-assets read auth" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'society-assets');
