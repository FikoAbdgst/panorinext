/** URL publik untuk objek pada bucket Supabase Storage yang bersifat publik. */
export function publicStorageUrl(
  bucket: string,
  path: string | null | undefined,
): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;

  return `${base}/storage/v1/object/public/${bucket}/${encodeURI(path)}`;
}
