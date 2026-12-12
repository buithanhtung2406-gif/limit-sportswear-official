"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, KeyRound, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

type Post = (payload: unknown, success: string) => Promise<unknown>;

export type PublicStaffAccessSettings = {
  enabled?: boolean;
  hasPassword?: boolean;
  sessionVersion?: number;
  updatedAt?: string;
};

interface StaffSettingsDialogProps {
  settings?: PublicStaffAccessSettings;
  post: Post;
  trigger?: React.ReactNode;
}

export function StaffSettingsDialog({
  settings,
  post,
  trigger,
}: StaffSettingsDialogProps) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(Boolean(settings?.enabled));
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [portalUrl, setPortalUrl] = useState("/nhap-don");

  useEffect(() => {
    setEnabled(Boolean(settings?.enabled));
    setPassword("");
    if (typeof window !== "undefined") {
      setPortalUrl(`${window.location.origin}/nhap-don`);
    }
  }, [settings, open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopied(true);
      toast.success("Đã sao chép đường link trang nhập đơn cho nhân viên!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Không thể tự sao chép. Hãy bôi đen và copy thủ công link bên dưới.");
    }
  };

  const handleSave = async () => {
    const trimmedPassword = password.trim();
    if (trimmedPassword && trimmedPassword.length < 4) {
      toast.error("Mật khẩu nhân viên cần tối thiểu 4 ký tự.");
      return;
    }
    if (enabled && !trimmedPassword && !settings?.hasPassword) {
      toast.error("Hãy đặt mật khẩu riêng cho nhân viên trước khi bật cổng nhập đơn.");
      return;
    }

    setSaving(true);
    try {
      await post(
        {
          action: "saveStaffSettings",
          enabled,
          password: trimmedPassword || undefined,
        },
        enabled
          ? "Đã lưu & kích hoạt cổng nhập đơn cho nhân viên!"
          : "Đã cập nhật trạng thái cổng nhân viên.",
      );
      setPassword("");
      setOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Không thể lưu cấu hình cổng nhân viên.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button type="button" variant="outline" size="sm" className="gap-1.5">
            <Users className="h-4 w-4 text-emerald-600" />
            Cổng nhân viên
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#0c4a6e]">
            <Users className="h-5 w-5 text-emerald-600" />
            Trang nhập đơn riêng cho Nhân viên
          </DialogTitle>
          <DialogDescription>
            Tách riêng màn hình chỉ để nhân viên lên đơn hàng mới; dữ liệu tự đồng bộ về sổ quản lý của bạn.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-950">
            <p className="flex items-center gap-1.5 font-extrabold text-emerald-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Phạm vi bảo mật của nhân viên:
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-emerald-900/90">
              <li><b>Được làm:</b> Tạo đơn mới (nhập tay hoặc dán tin nhắn Zalo), xem lại danh sách đơn vừa nhập trong ngày hôm nay để tránh trùng.</li>
              <li><b>Bị ẩn hoàn toàn:</b> Không xem được Thu chi, Doanh thu, Giá vốn, Lợi nhuận, Toàn bộ kho gốc, Đơn Shopee, Kê khai thuế và không sửa/xóa được đơn cũ.</li>
            </ul>
          </div>

          <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3.5">
            <Label className="text-xs font-bold text-[#0c4a6e]">
              Đường link gửi nhân viên mở trên máy ở tiệm
            </Label>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={portalUrl}
                className="bg-white font-mono text-xs text-slate-700"
                onClick={(e) => e.currentTarget.select()}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopy}
                className="shrink-0 gap-1"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Đã copy" : "Copy"}
              </Button>
              <a
                href="/nhap-don"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mở
              </a>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
            <div>
              <p className="text-sm font-bold text-slate-800">
                Cho phép nhân viên truy cập
              </p>
              <p className="text-xs text-slate-500">
                Tắt đi sẽ khóa ngay trang nhập đơn trên mọi máy nhân viên.
              </p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-5 w-5 accent-emerald-600"
            />
          </label>

          <div className="space-y-1.5">
            <Label htmlFor="staff-password" className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <KeyRound className="h-3.5 w-3.5 text-sky-600" />
              {settings?.hasPassword
                ? "Đổi mật khẩu cổng nhân viên (để trống nếu giữ nguyên)"
                : "Đặt mật khẩu cho nhân viên (tối thiểu 4 ký tự)"}
            </Label>
            <Input
              id="staff-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                settings?.hasPassword
                  ? "Nhập mật khẩu mới nếu muốn đổi..."
                  : "VD: nvlimit2026"
              }
              autoComplete="new-password"
            />
            <p className="text-[11px] text-slate-500">
              Mật khẩu này tách biệt hoàn toàn với mật khẩu quản trị (`/ke-toan`). Khi bạn đổi mật khẩu, máy nhân viên sẽ phải đăng nhập lại bằng mật khẩu mới.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t pt-3">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Đóng
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {saving ? "Đang lưu..." : "Lưu cấu hình"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
