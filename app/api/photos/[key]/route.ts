import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PHOTO_KEY } from "@/lib/photos";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!PHOTO_KEY.test(key)) return new Response("Not found", { status: 404 });
  const object = await getCloudflareContext().env.PHOTOS.get(key);
  if (!object) return new Response("Not found", { status: 404 });
  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      // Keys are random and never reused, so a photo can be cached forever.
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
