import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { SIGNUPS_COOKIE, verifySignupsCookie } from "@/lib/signups/session";
import { XLSX_TYPE, signupsWorkbook } from "@/lib/signups/sheet";
import { isSignupKind } from "@/lib/signups/signup";
import { listSignups } from "@/lib/signups/store";

export const dynamic = "force-dynamic";

/** The Excel list for one workshop or program: ?kind=workshop&slug=... */
export async function GET(request: NextRequest) {
  if (!verifySignupsCookie((await cookies()).get(SIGNUPS_COOKIE)?.value)) {
    return new Response("Enter the passcode at /admin first.", { status: 401 });
  }
  const kind = request.nextUrl.searchParams.get("kind");
  const slug = request.nextUrl.searchParams.get("slug");
  if (!isSignupKind(kind) || !slug) return new Response("Unknown list.", { status: 400 });

  try {
    const { filename, content } = signupsWorkbook(kind, slug, await listSignups({ kind, slug }));
    return new Response(Buffer.from(content), {
      headers: {
        "Content-Type": XLSX_TYPE,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("signups excel:", error);
    return new Response("The list could not be loaded.", { status: 503 });
  }
}
