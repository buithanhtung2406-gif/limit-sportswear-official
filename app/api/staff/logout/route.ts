import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { staffCookieName } from "@/lib/admin-auth";

export async function GET(request: Request) {
  (await cookies()).delete(staffCookieName);
  return NextResponse.redirect(new URL("/nhap-don/dang-nhap", request.url));
}
