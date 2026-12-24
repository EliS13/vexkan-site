import { readFile } from "@/lib/photos/store";

/**
 * A photograph uploaded at /admin/photos. Served from here so the files can
 * stay in a private bucket.
 *
 * Cached for hours rather than for good, although a file never changes, so one
 * that is taken down fades from caches the same day.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    const bytes = await readFile((await params).name);
    if (!bytes) return new Response("Not found", { status: 404 });
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=14400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("site photo:", error);
    return new Response("Unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
