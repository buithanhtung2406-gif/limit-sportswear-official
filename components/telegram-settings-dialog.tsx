"use client";

import { useEffect, useState } from "react";
import {
  Send,
  Bot,
  Bell,
  AlertTriangle,
  BarChart3,
  Check,
  ExternalLink,
  HelpCircle,
  RefreshCw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Link2,
  MessageSquarePlus,
} from "lucide-react";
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
import { type TelegramSettings, DEFAULT_TELEGRAM_SETTINGS } from "@/lib/telegram";

type Post = (payload: unknown, success: string) => Promise<unknown>;

interface TelegramSettingsDialogProps {
  settings?: TelegramSettings;
  post: Post;
  trigger?: React.ReactNode;
}

export function TelegramSettingsDialog({
  settings,
  post,
  trigger,
}: TelegramSettingsDialogProps) {
  const [open, setOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const [enabled, setEnabled] = useState(settings?.enabled ?? false);
  const [botToken, setBotToken] = useState(settings?.botToken ?? "");
  const [chatId, setChatId] = useState(settings?.chatId ?? "");
  const [notifyNewOrder, setNotifyNewOrder] = useState(settings?.notifyNewOrder ?? true);
  const [notifyLowStock, setNotifyLowStock] = useState(settings?.notifyLowStock ?? true);
  const [lowStockThreshold, setLowStockThreshold] = useState(settings?.lowStockThreshold ?? 5);
  const [notifyDailySummary, setNotifyDailySummary] = useState(settings?.notifyDailySummary ?? true);

  const [testing, setTesting] = useState(false);
  const [sendingReport, setSendingReport] = useState(false);
  const [registeringWebhook, setRegisteringWebhook] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync state when dialog opens or settings change
  useEffect(() => {
    if (settings) {
      setEnabled(settings.enabled ?? false);
      setBotToken(settings.botToken ?? "");
      setChatId(settings.chatId ?? "");
      setNotifyNewOrder(settings.notifyNewOrder ?? true);
      setNotifyLowStock(settings.notifyLowStock ?? true);
      setLowStockThreshold(settings.lowStockThreshold ?? 5);
      setNotifyDailySummary(settings.notifyDailySummary ?? true);
    }
  }, [settings, open]);

  const handleTest = async () => {
    if (!botToken.trim() || !chatId.trim()) {
      toast.error("Vui lòng điền Bot Token và Chat ID trước khi kiểm tra.");
      return;
    }
    setTesting(true);
    try {
      const res = (await post(
        {
          action: "testTelegram",
          telegram: { botToken: botToken.trim(), chatId: chatId.trim() },
        },
        "Đã gửi tin nhắn thử nghiệm thành công! Vui lòng kiểm tra Telegram.",
      )) as { ok?: boolean; error?: string };
      if (res && res.error) {
        toast.error(res.error);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gửi tin nhắn thử nghiệm thất bại.");
    } finally {
      setTesting(false);
    }
  };

  const handleRegisterWebhook = async () => {
    if (!botToken.trim() || !chatId.trim()) {
      toast.error("Vui lòng nhập Bot Token và Chat ID trước.");
      return;
    }
    setRegisteringWebhook(true);
    try {
      const res = (await post(
        {
          action: "registerTelegramWebhook",
          origin: typeof window !== "undefined" ? window.location.origin : "",
          telegram: { botToken: botToken.trim(), chatId: chatId.trim() },
        },
        "Đã kích hoạt nhận tin nhắn lên đơn qua Telegram thành công!",
      )) as { ok?: boolean; error?: string };
      if (res && res.error) {
        toast.error(res.error);
      } else {
        setEnabled(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kích hoạt Webhook thất bại.");
    } finally {
      setRegisteringWebhook(false);
    }
  };

  const handleSendReport = async () => {
    setSendingReport(true);
    try {
      const res = (await post(
        { action: "sendDailyTelegramReport" },
        "Đã gửi báo cáo doanh thu hôm nay vào Telegram!",
      )) as { ok?: boolean; error?: string };
      if (res && res.error) {
        toast.error(res.error);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gửi báo cáo thất bại.");
    } finally {
      setSendingReport(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await post(
        {
          action: "saveTelegramSettings",
          telegram: {
            enabled,
            botToken: botToken.trim(),
            chatId: chatId.trim(),
            notifyNewOrder,
            notifyLowStock,
            lowStockThreshold: Number(lowStockThreshold) || 5,
            notifyDailySummary,
          },
        },
        "Đã lưu cấu hình Bot Telegram thành công!",
      );
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lưu cấu hình thất bại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          trigger ? (
            (trigger as React.ReactElement)
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="gap-2 border-sky-300 bg-sky-50 font-bold text-sky-800 hover:bg-sky-100"
            >
              <Send className="h-4 w-4 text-sky-600" />
              <span>Bot Telegram</span>
            </Button>
          )
        }
      />
      <DialogContent className="max-h-[92vh] w-[95vw] max-w-2xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-sky-500 to-blue-600 text-white shadow-md">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <DialogTitle className="text-lg font-black text-[#0c4a6e]">
                Cấu hình Bot Telegram Thông Minh
              </DialogTitle>
              <DialogDescription className="text-xs text-[#64748b]">
                Tự động nhận thông báo đơn hàng mới, cảnh báo kho hết hàng và báo cáo doanh thu mỗi ngày.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Status card */}
        <div
          className={`mt-3 flex items-center justify-between rounded-2xl border p-4 transition-all ${
            enabled && botToken && chatId
              ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
              : "border-amber-200 bg-amber-50/70 text-amber-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl font-bold ${
                enabled && botToken && chatId
                  ? "bg-emerald-600 text-white"
                  : "bg-amber-500 text-white"
              }`}
            >
              {enabled && botToken && chatId ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide">
                {enabled && botToken && chatId
                  ? "Bot đang hoạt động"
                  : "Chưa kích hoạt hoặc thiếu mã kết nối"}
              </p>
              <p className="text-xs opacity-80">
                {enabled && botToken && chatId
                  ? "Hệ thống sẽ gửi thông báo tự động vào tài khoản Telegram đã kết nối."
                  : "Vui lòng nhập Bot Token và Chat ID, sau đó bật công tắc hoạt động bên dưới."}
              </p>
            </div>
          </div>

          <label className="relative inline-flex cursor-pointer items-center">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="peer sr-only"
            />
            <div className="peer h-6 w-11 rounded-full bg-slate-200 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-sky-600 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none"></div>
          </label>
        </div>

        {/* Collapsible Guide */}
        <div className="mt-3 rounded-2xl border border-sky-100 bg-sky-50/50 p-3.5 text-xs text-[#0c4a6e]">
          <button
            type="button"
            onClick={() => setShowGuide(!showGuide)}
            className="flex w-full items-center justify-between font-bold"
          >
            <span className="flex items-center gap-1.5 text-sky-700">
              <HelpCircle className="h-4 w-4" />
              Hướng dẫn lấy Bot Token và Chat ID trong 2 phút (Hoàn toàn miễn phí)
            </span>
            {showGuide ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showGuide && (
            <div className="mt-3 space-y-2.5 border-t border-sky-200/60 pt-3 text-[12px] leading-relaxed text-slate-700">
              <div className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[11px] font-bold text-white">
                  1
                </span>
                <div>
                  Mở ứng dụng Telegram, gõ tìm <b>@BotFather</b> (tài khoản có tích xanh).
                </div>
              </div>
              <div className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[11px] font-bold text-white">
                  2
                </span>
                <div>
                  Bấm <b>Start</b> → gửi lệnh <code>/newbot</code> → đặt tên hiển thị cho bot → đặt tên username kết thúc bằng chữ <code>bot</code> (Ví dụ: <code>LimitSportswear_bot</code>).
                </div>
              </div>
              <div className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[11px] font-bold text-white">
                  3
                </span>
                <div>
                  BotFather sẽ gửi cho bạn đoạn mã <b>HTTP API Token</b> (Ví dụ: <code>7123456789:AAHk...</code>). Hãy sao chép mã đó dán vào ô <b>Bot Token</b> bên dưới.
                </div>
              </div>
              <div className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[11px] font-bold text-white">
                  4
                </span>
                <div>
                  Bấm vào đường link bot vừa tạo (ví dụ <code>t.me/LimitSportswear_bot</code>) và bấm <b>Start</b> một lần để kích hoạt bot.
                </div>
              </div>
              <div className="flex gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-600 text-[11px] font-bold text-white">
                  5
                </span>
                <div>
                  Tìm bot <b>@userinfobot</b> trên Telegram → bấm <b>Start</b> → copy dãy số <b>Id</b> (Ví dụ: <code>123456789</code>) dán vào ô <b>Chat ID</b>. 
                  <i>(Nếu muốn báo vào Nhóm: Mời bot vào nhóm chat và lấy ID của nhóm)</i>.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Configuration Form */}
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-bold text-slate-700">
                Telegram Bot Token <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="Ví dụ: 7891234567:AAHkYQ_example..."
                className="font-mono text-xs"
                required={enabled}
              />
              <p className="text-[11px] text-slate-500">
                Lấy từ @BotFather trên Telegram khi tạo bot mới.
              </p>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-bold text-slate-700">
                Chat ID nhận thông báo <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="Ví dụ: 123456789 (Cá nhân) hoặc -100123456789 (Nhóm)"
                className="font-mono text-xs"
                required={enabled}
              />
              <p className="text-[11px] text-slate-500">
                ID cá nhân lấy từ @userinfobot hoặc ID của nhóm chat chung của cửa hàng.
              </p>
            </div>
          </div>

          {/* 2-way Webhook: Receive orders from Telegram messages */}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-950">
                  <MessageSquarePlus className="h-4 w-4 text-indigo-600" />
                  Nhận đơn hàng trực tiếp từ tin nhắn Telegram (Webhook 2 chiều)
                </p>
                <p className="text-[11px] leading-relaxed text-indigo-900/80">
                  Copy tin nhắn báo đơn từ Zalo gửi cho Bot Telegram → Bot tự bóc tách và hiện nút{" "}
                  <b>“✅ Xác nhận lên đơn”</b> ngay trên chat.
                </p>
                {settings?.webhookUrl && (
                  <p className="text-[11px] font-semibold text-emerald-700">
                    ✓ Đã liên kết Webhook ({settings.webhookUrl})
                  </p>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleRegisterWebhook}
                disabled={registeringWebhook || !botToken.trim() || !chatId.trim()}
                className="h-9 shrink-0 gap-1.5 bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700"
              >
                {registeringWebhook ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                {registeringWebhook
                  ? "Đang kết nối..."
                  : settings?.webhookUrl
                    ? "Cập nhật Webhook"
                    : "Kích hoạt nhận đơn"}
              </Button>
            </div>
          </div>

          {/* Notification toggles */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              Tùy chọn loại thông báo tự động
            </p>

            <label className="flex cursor-pointer items-center justify-between py-1 text-xs font-semibold text-slate-700">
              <span className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-emerald-600" />
                Thông báo ngay khi có Đơn hàng mới (Khách, sản phẩm, số tiền)
              </span>
              <input
                type="checkbox"
                checked={notifyNewOrder}
                onChange={(e) => setNotifyNewOrder(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
            </label>

            <div className="flex flex-col gap-2 border-t border-slate-200/80 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Cảnh báo khi tồn kho sản phẩm xuống thấp
              </label>
              <div className="flex items-center gap-2 pl-6 sm:pl-0">
                <span className="text-[11px] text-slate-500">Báo khi còn ≤</span>
                <Input
                  type="number"
                  min="1"
                  max="100"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(Number(e.target.value) || 5)}
                  className="h-7 w-16 bg-white text-center text-xs font-bold"
                />
                <span className="text-[11px] text-slate-500">chiếc</span>
                <input
                  type="checkbox"
                  checked={notifyLowStock}
                  onChange={(e) => setNotifyLowStock(e.target.checked)}
                  className="ml-1 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between border-t border-slate-200/80 pt-2 text-xs font-semibold text-slate-700">
              <span className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-sky-600" />
                Bật tính năng Báo cáo tổng kết doanh thu & dòng tiền hàng ngày
              </span>
              <input
                type="checkbox"
                checked={notifyDailySummary}
                onChange={(e) => setNotifyDailySummary(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
            </label>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col justify-between gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTest}
                disabled={testing}
                className="h-9 gap-1.5 border-sky-300 text-xs font-bold text-sky-800 hover:bg-sky-50"
              >
                {testing ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                )}
                {testing ? "Đang gửi..." : "Gửi thử nghiệm"}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSendReport}
                disabled={sendingReport || !botToken || !chatId}
                className="h-9 gap-1.5 border-emerald-300 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                title="Gửi ngay báo cáo doanh thu & dòng tiền ngày hôm nay vào Telegram"
              >
                {sendingReport ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BarChart3 className="h-3.5 w-3.5 text-emerald-600" />
                )}
                {sendingReport ? "Đang gửi..." : "Báo cáo hôm nay"}
              </Button>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setOpen(false)}
                className="h-9 text-xs"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="h-9 gap-1.5 bg-[#0c4a6e] text-xs font-bold text-white hover:bg-[#075985]"
              >
                {saving ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {saving ? "Đang lưu..." : "Lưu cài đặt"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
