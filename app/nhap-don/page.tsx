import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appState } from "@/db/schema";
import { isAdminSession, isStaffSession, type StaffAccessSettings } from "@/lib/admin-auth";
import { StaffLogin } from "@/components/staff-login";
import { StaffOrderPortal } from "@/components/staff-order-portal";

export const dynamic = "force-dynamic";

export default async function StaffPortalPage() {
  const adminOk = await isAdminSession();
  if (!adminOk) {
    const row = await getDb().query.appState.findFirst({
      where: eq(appState.key, "limit-sportswear-data"),
    });
    const parsed = row
      ? (JSON.parse(row.value) as {
          settings?: { staffAccess?: StaffAccessSettings };
        })
      : null;
    const staff = parsed?.settings?.staffAccess;
    const enabled = staff?.enabled ?? true;
    if (!enabled) {
      return (
        <main className="grid min-h-screen place-items-center bg-slate-50 px-5 text-slate-900">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
            <h1 className="text-lg font-black">Cổng nhập đơn tạm đóng</h1>
            <p className="mt-2 text-sm text-slate-500">
              Trang nhập đơn hiện chưa được mở.
            </p>
          </div>
        </main>
      );
    }
    if (staff?.requirePassword && !(await isStaffSession(staff))) return <StaffLogin />;
  }
  return <StaffOrderPortal />;
}
