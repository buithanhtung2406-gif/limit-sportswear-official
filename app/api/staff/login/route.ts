import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { appState } from "@/db/schema";
import {
  createStaffSessionValue,
  staffCookieName,
  verifyStaffPassword,
  type StaffAccessSettings,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { password } = (await request.json()) as { password?: string };
  const row = await getDb().query.appState.findFirst({
    where: eq(appState.key, "limit-sportswear-data"),
  });
  const parsed = row ? (JSON.parse(row.value) as { settings?: { staffAccess?: StaffAccessSettings } }) : null;
  const staff = parsed?.settings?.staffAccess;

  if (!staff?.enabled || !staff.passwordHash) {
    return NextResponse.json(
      { error: "Cổng nhập đơn nhân viên chưa được bật. Hãy nhờ chủ shop bật và đặt mật khẩu trong trang Kế toán." },
      { status: 403 },
    );
  }
  if (!password || !(await verifyStaffPassword(password, staff))) {
    return NextResponse.json({ error: "Mật khẩu cổng nhân viên chưa đúng." }, { status: 401 });
  }

  const sessionValue = await createStaffSessionValue(staff.sessionVersion);
  if (!sessionValue) {
    return NextResponse.json({ error: "Chưa cấu hình khóa phiên đăng nhập." }, { status: 503 });
  }

  (await cookies()).set(staffCookieName, sessionValue, {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return NextResponse.json({ ok: true });
}
