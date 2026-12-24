import { getState } from "@/lib/kiosk/store";
import { isAdminGateConfigured } from "@/lib/kiosk/admin";
import { Enroll } from "./Enroll";

export const dynamic = "force-dynamic";

export default async function EnrollPage() {
  if (!isAdminGateConfigured()) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 p-8">
        <h1 className="font-serif text-3xl font-bold">Enrollment is closed</h1>
        <p className="text-k-sketch">
          Set <code className="text-k-bolt-ink">KIOSK_ADMIN_PASSCODE</code> in the
          environment and restart, so signing members up needs an organizer.
        </p>
      </div>
    );
  }

  /*
   * The count and nothing else. This page opens for anybody, and whatever a
   * client component is handed is written into its HTML.
   */
  const { members } = await getState();
  return <Enroll rosterCount={members.length} />;
}
