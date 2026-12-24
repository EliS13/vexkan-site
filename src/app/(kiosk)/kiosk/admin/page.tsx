import { isAdminGateConfigured } from "@/lib/kiosk/admin";
import { Admin } from "./Admin";

export const dynamic = "force-dynamic";

export default function AdminPage() {
  if (!isAdminGateConfigured()) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-4 p-8">
        <h1 className="font-serif text-3xl font-bold">Admin is closed</h1>
        <p className="text-k-sketch">
          Set <code className="text-k-bolt-ink">KIOSK_ADMIN_PASSCODE</code> in the
          environment and restart, so organizing groups needs an administrator.
        </p>
      </div>
    );
  }

  /*
   * Nothing is passed in. This page opens for anybody, and whatever a client
   * component is handed is written into its HTML, so the roster only ever comes
   * from /api/admin in reply to the passcode.
   */
  return <Admin />;
}
