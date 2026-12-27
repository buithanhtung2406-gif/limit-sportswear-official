"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Users } from "lucide-react";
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
  requirePassword?: boolean;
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
  const [enabled, setEnabled] = useState(settings?.enabled ?? true);
  const [requirePassword, setRequirePassword] = useState(settings?.requirePassword ?? false);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [portalUrl, setPortalUrl] = useState("/nhap-don");

  useEffect(() => {
    setEnabled(settings?.enabled ?? true);
    setRequirePassword(settings?.requirePassword ?? false);
    setPassword("");
    if (typeof window !== "undefined") {
      setPortalUrl(`${window.location.origin}/nhap-don`);
    }
  }, [settings, open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopied(true);
      toast.success("Đã sao chép đường link trang nhập đơn!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Không thể tự sao chép. Hãy chọn và copy link bên dưới.");
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await post(
        {
          action: "saveStaffSettings",
          enabled,
          requirePassword,
          password: requirePassword ? password : "",
        },
        enabled
          ? "Đã bật trang nhập đơn cho nhân viên."
          : "Đã tạm đóng trang nhập đơn nhân viên.",
      );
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#0c4a6e]">
            <Users className="h-5 w-5 text-emerald-600" />
            Link nhập đơn cho nhân viên
          </DialogTitle>
          <DialogDescription>
            Nhân viên mở link bên dưới để nhập đơn và không thấy dữ liệu kế toán. Nên đặt mật khẩu để người lạ có link không vào được.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3.5">
            <Label className="text-xs font-bold text-[#0c4a6e]">
              Đường link trang nhập đơn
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
                Mở trang nhập đơn nhân viên
              </p>
              <p className="text-xs text-slate-500">
                Tắt đi nếu muốn tạm khóa trang `/nhap-don`.
              </p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-5 w-5 accent-emerald-600"
            />
          </label>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-800">Cần mật khẩu để vào</p>
                <p className="text-xs text-slate-500">
                  Khi không đặt mật khẩu, tên khách trong danh sách đơn sẽ bị ẩn.
                </p>
              </div>
              <input
                type="checkbox"
                checked={requirePassword}
                onChange={(e) => setRequirePassword(e.target.checked)}
                className="h-5 w-5 accent-emerald-600"
              />
            </label>
            {requirePassword && (
              <div className="grid gap-2">
                <Label htmlFor="staff-new-password">Mật khẩu cho nhân viên</Label>
                <Input
                  id="staff-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={settings?.requirePassword ? "Để trống nếu giữ mật khẩu cũ" : "Ít nhất 8 ký tự"}
                />
              </div>
            )}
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
              {saving ? "Đang lưu..." : "Lưu"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
