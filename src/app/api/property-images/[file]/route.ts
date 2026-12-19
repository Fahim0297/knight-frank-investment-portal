/**
 * Serves property photos to signed-in users only. Photos are kept outside
 * /public so they cannot be downloaded without a valid session.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/lib/auth/auth";
import { isSafeImageName } from "@/lib/property-images";

const IMAGE_DIR = path.join(process.cwd(), "data/images/properties");

export async function GET(request: Request, { params }: RouteContext<"/api/property-images/[file]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.banned) return new Response("Not signed in", { status: 401 });

  const { file } = await params;
  if (!isSafeImageName(file)) return new Response("Not found", { status: 404 });

  try {
    const bytes = await readFile(path.join(IMAGE_DIR, file));
    return new Response(bytes, {
      headers: {
        "Content-Type": "image/jpeg",
        // Browser may keep it for an hour; shared caches must not store it.
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
