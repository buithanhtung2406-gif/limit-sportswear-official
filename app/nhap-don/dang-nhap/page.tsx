"use client";

import { FormEvent, useState } from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function StaffLoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    try {
      const response = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error || "Không thể đăng nhập cổng nhân viên.");
        return;
      }
      window.location.replace("/nhap-don");
    } catch {
      setError("Không thể kết nối máy chủ. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#064e3b] px-5 py-10 text-[#064e3b]">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl sm:p-9">
        <div className="mb-7 flex items-center gap-4">
          <div className="grid size-12 place-items-center rounded-2xl bg-emerald-200 font-black text-emerald-950">
            LS
          </div>
          <div>
            <p className="text-lg font-black">LIMIT SPORTSWEAR</p>
            <p className="text-sm text-slate-500">Cổng nhập đơn nhân viên</p>
          </div>
        </div>
        <div className="mb-6 grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
          <Users className="size-5" />
        </div>
        <h1 className="text-2xl font-black text-slate-900">
          Đăng nhập nhân viên
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Nhập mật khẩu cổng nhân viên do chủ shop cấp để tạo đơn hàng mới.
        </p>
        <form onSubmit={submit} className="mt-7 grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="staff-login-password">Mật khẩu nhân viên</Label>
            <Input
              id="staff-login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
            />
          </div>
          {error && (
            <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {error}
            </p>
          )}
          <Button
            size="lg"
            disabled={busy}
            className="bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {busy ? "Đang đăng nhập..." : "Vào trang nhập đơn"}
          </Button>
        </form>
      </section>
    </main>
  );
}
