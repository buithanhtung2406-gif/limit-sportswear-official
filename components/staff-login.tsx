"use client";

import { FormEvent, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StaffLogin() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (response.ok) {
        window.location.reload();
        return;
      }
      const result = (await response.json()) as { error?: string };
      setError(result.error || "Không thể đăng nhập.");
    } catch {
      setError("Lỗi kết nối. Vui lòng thử lại.");
    }
    setBusy(false);
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-5 text-slate-900">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
          <LockKeyhole className="size-5" />
        </div>
        <h1 className="text-lg font-black">Trang nhập đơn nhân viên</h1>
        <p className="mt-1 text-sm text-slate-500">
          Nhập mật khẩu do chủ shop cung cấp.
        </p>
        <form onSubmit={submit} className="mt-5 grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="staff-password">Mật khẩu</Label>
            <Input
              id="staff-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              {error}
            </p>
          )}
          <Button disabled={busy} className="bg-emerald-600 text-white hover:bg-emerald-700">
            {busy ? "Đang vào..." : "Vào nhập đơn"}
          </Button>
        </form>
      </section>
    </main>
  );
}
