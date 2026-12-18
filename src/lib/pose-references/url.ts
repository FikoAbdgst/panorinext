import { STORAGE_BUCKETS } from "@/lib/constants";

/** URL publik gambar referensi pose pada bucket `pose-references`. */
export function getPoseReferencePublicUrl(imagePath: string): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) {
    return imagePath;
  }
  return `${base}/storage/v1/object/public/${STORAGE_BUCKETS.poseReferences}/${imagePath}`;
}
