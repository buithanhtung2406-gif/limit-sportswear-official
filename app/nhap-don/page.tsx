import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { appState } from "@/db/schema";
import {
  isAdminSession,
  isStaffSession,
  type StaffAccessSettings,
} from "@/lib/admin-auth";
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
    const staffOk = await isStaffSession(parsed?.settings?.staffAccess);
    if (!staffOk) {
      redirect("/nhap-don/dang-nhap");
    }
  }
  return <StaffOrderPortal />;
}
