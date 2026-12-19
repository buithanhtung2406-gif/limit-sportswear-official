"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Printer,
  FileSpreadsheet,
  Settings2,
  ChevronDown,
  ChevronUp,
  Calendar,
  Building2,
  Check,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type CashFlowItem = {
  id: number;
  type: string;
  category: string;
  amount: number;
  partner: string;
  reference: string;
  note: string;
  transactionDate: string;
};

export type OrderItemSummary = {
  id: number;
  code: string;
  totalAmount: number;
  shippingFee: number;
  paymentStatus: string;
  returned?: number;
};

export function cashBookEntryAmount(
  c: CashFlowItem,
  orders: OrderItemSummary[],
  excludeShippingOnly = false,
): number {
  if (c.type !== "Thu") return c.amount;
  const order = c.reference
    ? orders.find((o) => o.code === c.reference)
    : undefined;
  if (order) {
    if (c.note === "Tự động từ đơn hàng") {
      if (order.returned) return 0;
      const isPaid =
        order.paymentStatus === "Đã thanh toán" ||
        order.paymentStatus === "Đã nhận";
      return isPaid
        ? Math.max(0, order.totalAmount - (order.shippingFee || 0))
        : 0;
    }
    if (
      !order.returned &&
      (order.shippingFee || 0) > 0 &&
      c.amount === order.totalAmount
    ) {
      return Math.max(0, c.amount - order.shippingFee);
    }
  }
  if (excludeShippingOnly) {
    const label = `${c.category || ""} ${c.note || ""}`.trim();
    if (
      /^(?:tiền|phí)\s*(?:ship|vận chuyển|giao hàng)\b|^(?:thu hộ\s*ship|ship\s*khách trả)\b/i.test(
        label,
      )
    ) {
      return 0;
    }
  }
  return c.amount;
}

export type CashBookPrinterDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cashList: CashFlowItem[];
  orders?: OrderItemSummary[];
  defaultType?: "Thu" | "Chi" | "Quỹ";
  selectedMonth: string;
  defaultQuarter?: string;
};

export type BusinessInfo = {
  unitName: string;
  taxCode: string;
  address: string;
  preparedBy: string;
  accountant: string;
  representative: string;
  signDate: string;
};

const DEFAULT_BUSINESS_INFO: BusinessInfo = {
  unitName: "HỘ KINH DOANH LIMIT SPORTSWEAR",
  taxCode: "",
  address: "",
  preparedBy: "Người lập biểu",
  accountant: "Kế toán",
  representative: "Chủ hộ kinh doanh",
  signDate: "",
};

export function numberToVietnameseWords(n: number): string {
  if (n === 0) return "Không đồng";
  if (n < 0) return "Âm " + numberToVietnameseWords(Math.abs(n)).toLowerCase();

  const digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
  const units = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ"];

  function readTriple(triple: number, showZeroHundred: boolean): string {
    const a = Math.floor(triple / 100);
    const b = Math.floor((triple % 100) / 10);
    const c = triple % 10;
    let res = "";

    if (a > 0 || showZeroHundred) {
      res += digits[a] + " trăm ";
    }

    if (b > 1) {
      res += digits[b] + " mươi ";
      if (c === 1) res += "mốt ";
      else if (c === 5) res += "lăm ";
      else if (c > 0) res += digits[c] + " ";
    } else if (b === 1) {
      res += "mười ";
      if (c === 5) res += "lăm ";
      else if (c > 0) res += digits[c] + " ";
    } else if (b === 0 && (a > 0 || showZeroHundred)) {
      if (c > 0) res += "lẻ " + digits[c] + " ";
    } else if (b === 0 && a === 0) {
      if (c > 0) res += digits[c] + " ";
    }
    return res.trim();
  }

  let num = Math.floor(n);
  const triples: number[] = [];
  while (num > 0) {
    triples.push(num % 1000);
    num = Math.floor(num / 1000);
  }

  let result = "";
  for (let i = triples.length - 1; i >= 0; i--) {
    const t = triples[i];
    if (t > 0) {
      const showZero = i < triples.length - 1;
      const s = readTriple(t, showZero);
      result += s + " " + units[i] + " ";
    }
  }

  result = result.trim();
  if (!result) return "Không đồng";
  result = result.charAt(0).toUpperCase() + result.slice(1) + " đồng chẵn.";
  return result.replace(/\s+/g, " ");
}

function formatVND(n: number): string {
  return n.toLocaleString("vi-VN");
}

function formatDateVN(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr.slice(0, 10);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function CashBookPrinterDialog({
  open,
  onOpenChange,
  cashList,
  orders = [],
  defaultType = "Thu",
  selectedMonth,
  defaultQuarter,
}: CashBookPrinterDialogProps) {
  const [bookType, setBookType] = useState<"Thu" | "Chi" | "Quỹ">(defaultType);
  const [periodMode, setPeriodMode] = useState<"month" | "quarter">("month");
  const [month, setMonth] = useState(selectedMonth || new Date().toISOString().slice(0, 7));

  // Determine current quarter
  const currentYear = Number((selectedMonth || new Date().toISOString()).slice(0, 4));
  const currentMonthIdx = Number((selectedMonth || new Date().toISOString()).slice(5, 7)) - 1;
  const initialQ = defaultQuarter || `${currentYear}-Q${Math.floor(currentMonthIdx / 3) + 1}`;
  const [quarter, setQuarter] = useState(initialQ);

  const [openingBalance, setOpeningBalance] = useState<number>(0);
  const [showConfig, setShowConfig] = useState(false);
  const [businessInfo, setBusinessInfo] = useState<BusinessInfo>(DEFAULT_BUSINESS_INFO);

  // Sync defaultType when dialog opens
  useEffect(() => {
    if (open) {
      setBookType(defaultType);
      if (defaultQuarter) {
        setPeriodMode("quarter");
        setQuarter(defaultQuarter);
      }
    }
  }, [open, defaultType, defaultQuarter]);

  // Load business info from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("limit_tax_book_business_info");
      if (saved) {
        const parsed = JSON.parse(saved);
        setBusinessInfo((prev) => ({ ...prev, ...parsed }));
      }
    } catch {}
  }, []);

  const updateBusinessInfo = (patch: Partial<BusinessInfo>) => {
    setBusinessInfo((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem("limit_tax_book_business_info", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Quarter options (past 2 years)
  const quarterOptions = useMemo(() => {
    const list: string[] = [];
    const thisYear = new Date().getFullYear();
    for (let y = thisYear; y >= thisYear - 1; y--) {
      for (let q = 4; q >= 1; q--) {
        list.push(`${y}-Q${q}`);
      }
    }
    return list;
  }, []);

  // Filter items by period
  const filteredCash = useMemo(() => {
    let startStr = "";
    let endStr = "";

    if (periodMode === "month") {
      startStr = `${month}-01`;
      endStr = `${month}-31T23:59:59`;
    } else {
      const [y, q] = quarter.split("-Q");
      const qNum = Number(q);
      const startM = String((qNum - 1) * 3 + 1).padStart(2, "0");
      const endM = String(qNum * 3).padStart(2, "0");
      startStr = `${y}-${startM}-01`;
      endStr = `${y}-${endM}-31T23:59:59`;
    }

    return cashList
      .filter((item) => {
        const d = item.transactionDate.slice(0, 10);
        return d >= startStr.slice(0, 10) && d <= endStr.slice(0, 10);
      })
      .sort((a, b) => a.transactionDate.localeCompare(b.transactionDate) || a.id - b.id);
  }, [cashList, periodMode, month, quarter]);

  const rowAmount = (c: CashFlowItem) =>
    cashBookEntryAmount(c, orders, true);

  // Specific rows for Thu (loại trừ dòng chỉ thu phí ship nếu có)
  const thuRows = useMemo(() => {
    return filteredCash.filter((c) => c.type === "Thu" && rowAmount(c) > 0);
  }, [filteredCash, orders]);

  const totalThu = useMemo(() => {
    return thuRows.reduce((sum, c) => sum + cashBookEntryAmount(c, orders, true), 0);
  }, [thuRows, orders]);

  // Specific rows for Chi
  const chiRows = useMemo(() => {
    return filteredCash.filter((c) => c.type === "Chi");
  }, [filteredCash]);

  const totalChi = useMemo(() => {
    return chiRows.reduce((sum, c) => sum + cashBookEntryAmount(c, orders, false), 0);
  }, [chiRows, orders]);

  // All Cash rows for Quỹ
  const quyRows = useMemo(() => {
    return filteredCash.filter((c) => c.type === "Thu" || c.type === "Chi");
  }, [filteredCash]);

  // Period label text
  const periodLabel = useMemo(() => {
    if (periodMode === "month") {
      const [y, m] = month.split("-");
      return `Tháng ${m} năm ${y}`;
    }
    const [y, q] = quarter.split("-Q");
    const qNum = Number(q);
    const startM = (qNum - 1) * 3 + 1;
    const endM = qNum * 3;
    return `Quý ${q} năm ${y} (Từ tháng ${startM} đến tháng ${endM}/${y})`;
  }, [periodMode, month, quarter]);

  // Auto sign date fallback
  const displaySignDate = useMemo(() => {
    if (businessInfo.signDate.trim()) return businessInfo.signDate;
    const today = new Date();
    return `Ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;
  }, [businessInfo.signDate]);

  // Title for Book
  const bookTitle = useMemo(() => {
    if (bookType === "Thu") return "SỔ THEO DÕI DOANH THU BÁN HÀNG HÓA, DỊCH VỤ";
    if (bookType === "Chi") return "SỔ CHI TIẾT CHI PHÍ SẢN XUẤT, KINH DOANH";
    return "SỔ QUỸ TIỀN MẶT";
  }, [bookType]);

  const formCode = useMemo(() => {
    if (bookType === "Thu") return "Mẫu số S2-HKD";
    if (bookType === "Chi") return "Mẫu số S3-HKD";
    return "Mẫu số S1-HKD";
  }, [bookType]);

  // Handle browser Print
  const handlePrint = () => {
    const printContent = document.getElementById("printable-cash-book-layout");
    if (!printContent) return;

    const win = window.open("", "_blank");
    if (!win) {
      window.print();
      return;
    }

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>${bookTitle} - ${periodLabel}</title>
  <meta charset="utf-8" />
  <style>
    @page {
      size: A4 ${bookType === "Quỹ" ? "landscape" : "portrait"};
      margin: 15mm 12mm 15mm 12mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      font-family: 'Times New Roman', Times, serif;
      font-size: 13px;
      line-height: 1.35;
      color: #000;
      margin: 0;
      padding: 0;
      background: #fff;
    }
    .header-table {
      width: 100%;
      margin-bottom: 15px;
      border-collapse: collapse;
    }
    .header-table td {
      vertical-align: top;
      border: none;
      padding: 0;
    }
    .unit-info {
      font-size: 12.5px;
      text-align: left;
      line-height: 1.4;
    }
    .unit-info .unit-name {
      font-size: 13px;
      font-weight: bold;
      text-transform: uppercase;
    }
    .form-meta {
      text-align: center;
      font-size: 11.5px;
      font-style: italic;
      line-height: 1.35;
    }
    .form-meta strong {
      font-size: 12.5px;
      font-style: normal;
      display: block;
      margin-bottom: 2px;
    }
    .title-box {
      text-align: center;
      margin: 15px 0 12px 0;
    }
    .title-box h1 {
      font-size: 17px;
      font-weight: bold;
      text-transform: uppercase;
      margin: 0 0 3px 0;
    }
    .title-box .period {
      font-size: 13px;
      font-style: italic;
      margin: 0;
    }
    .currency-label {
      text-align: right;
      font-size: 12px;
      font-style: italic;
      margin-bottom: 5px;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    table.data-table th, table.data-table td {
      border: 1px solid #000;
      padding: 5px 6px;
      font-size: 12px;
    }
    table.data-table th {
      background-color: #f2f2f2 !important;
      font-weight: bold;
      text-align: center;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .font-bold { font-weight: bold; }
    .font-italic { font-style: italic; }
    .words-amount {
      margin-top: 6px;
      margin-bottom: 16px;
      font-size: 13px;
      font-style: italic;
    }
    .signature-section {
      width: 100%;
      margin-top: 15px;
      page-break-inside: avoid;
      border-collapse: collapse;
    }
    .signature-section td {
      vertical-align: top;
      text-align: center;
      border: none;
      padding: 0 5px;
      width: 33.33%;
    }
    .sig-date {
      text-align: right;
      font-style: italic;
      font-size: 12.5px;
      margin-bottom: 8px;
      padding-right: 25px;
    }
    .sig-title {
      font-weight: bold;
      font-size: 12.5px;
      text-transform: uppercase;
    }
    .sig-note {
      font-size: 11px;
      font-style: italic;
      margin-top: 2px;
      margin-bottom: 60px;
    }
    .sig-name {
      font-weight: bold;
      font-size: 13px;
    }
  </style>
</head>
<body>
  ${printContent.innerHTML}
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 350);
  };

  // Export to Excel compatible HTML format
  const handleExportExcel = () => {
    const printContent = document.getElementById("printable-cash-book-layout");
    if (!printContent) return;

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <style>
          table { border-collapse: collapse; }
          th, td { border: 0.5pt solid black; font-family: Arial; font-size: 10pt; }
          th { background-color: #d9eaf7; font-weight: bold; }
        </style>
      </head>
      <body>
        ${printContent.innerHTML}
      </body>
      </html>
    `;

    const blob = new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const cleanPeriod = periodMode === "month" ? month : quarter;
    a.download = `So_${bookType}_${cleanPeriod}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[95vh] w-[96vw] max-w-5xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <DialogTitle className="text-xl font-black text-[#1f4e78]">
                In Sổ Thu / Sổ Chi Kê Khai Thuế
              </DialogTitle>
              <DialogDescription className="text-xs text-[#64748b]">
                Xuất biểu mẫu chuẩn Thông tư 88/2021/TT-BTC dùng cho kê khai thuế và lưu trữ chứng từ.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                className="h-9 gap-1.5 border-[#9cc9e8] text-xs font-bold text-[#1f4e78] hover:bg-[#e0f2fe]"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Xuất Excel (.xls)
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handlePrint}
                className="h-9 gap-1.5 bg-[#1f4e78] text-xs font-bold text-white hover:bg-[#163a5d]"
              >
                <Printer className="h-4 w-4" />
                In Sổ / Xuất PDF
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Control toolbar */}
        <div className="mt-3 space-y-3 rounded-2xl border border-[#bae6fd] bg-[#f8fcff] p-3 text-sm">
          {/* Tabs for Book Type */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e0f2fe] pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-bold text-[#1f4e78]">Chọn loại sổ:</span>
              <button
                type="button"
                onClick={() => setBookType("Thu")}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                  bookType === "Thu"
                    ? "bg-[#1f4e78] text-white shadow-sm"
                    : "bg-white text-[#445267] border border-[#c9dceb] hover:bg-slate-50"
                }`}
              >
                📖 Sổ Thu tiền (S2-HKD)
              </button>
              <button
                type="button"
                onClick={() => setBookType("Chi")}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                  bookType === "Chi"
                    ? "bg-[#1f4e78] text-white shadow-sm"
                    : "bg-white text-[#445267] border border-[#c9dceb] hover:bg-slate-50"
                }`}
              >
                📕 Sổ Chi phí (S3-HKD)
              </button>
              <button
                type="button"
                onClick={() => setBookType("Quỹ")}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                  bookType === "Quỹ"
                    ? "bg-[#1f4e78] text-white shadow-sm"
                    : "bg-white text-[#445267] border border-[#c9dceb] hover:bg-slate-50"
                }`}
              >
                📗 Sổ Quỹ tiền mặt (S1-HKD)
              </button>
            </div>

            {/* Config Toggle */}
            <button
              type="button"
              onClick={() => setShowConfig(!showConfig)}
              className="flex items-center gap-1 text-xs font-bold text-[#0369a1] hover:underline"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {showConfig ? "Ẩn thông tin hộ kinh doanh" : "Chỉnh sửa thông tin HKD & Người ký"}
              {showConfig ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>

          {/* Period selector */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#1f4e78]">Kỳ in:</span>
              <div className="inline-flex rounded-lg border border-[#c9dceb] bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPeriodMode("month")}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    periodMode === "month" ? "bg-[#1f4e78] text-white" : "text-[#445267]"
                  }`}
                >
                  Theo Tháng
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodMode("quarter")}
                  className={`rounded-md px-2.5 py-1 font-semibold ${
                    periodMode === "quarter" ? "bg-[#1f4e78] text-white" : "text-[#445267]"
                  }`}
                >
                  Theo Quý (Kê khai thuế)
                </button>
              </div>
            </div>

            {periodMode === "month" ? (
              <div className="flex items-center gap-2">
                <Label className="text-xs font-bold text-[#445267]">Chọn tháng:</Label>
                <Input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="h-8 w-36 bg-white text-xs font-semibold"
                />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Label className="text-xs font-bold text-[#445267]">Chọn quý:</Label>
                <select
                  value={quarter}
                  onChange={(e) => setQuarter(e.target.value)}
                  className="h-8 rounded-md border border-input bg-white px-2.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-[#38bdf8]"
                >
                  {quarterOptions.map((q) => (
                    <option key={q} value={q}>
                      {q.replace("-Q", " · Quý ")}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {bookType === "Quỹ" && (
              <div className="flex items-center gap-2">
                <Label className="text-xs font-bold text-[#445267]">Tồn đầu kỳ (đ):</Label>
                <Input
                  type="number"
                  min="0"
                  step="1000"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(Number(e.target.value) || 0)}
                  className="h-8 w-36 bg-white text-xs font-bold text-[#1f4e78]"
                />
              </div>
            )}
          </div>

          {/* Business Info Form (Collapsible) */}
          {showConfig && (
            <div className="grid gap-2.5 rounded-xl border border-[#d8eef9] bg-white p-3 pt-2 text-xs sm:grid-cols-3">
              <div className="sm:col-span-3 pb-1 border-b border-slate-100 flex items-center justify-between text-[#1f4e78] font-bold">
                <span className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" /> Thông tin in trên tiêu đề sổ (Tự động lưu lại):
                </span>
                <span className="text-[11px] font-normal text-[#64748b]">
                  Bạn có thể bổ sung hoặc sửa trực tiếp tại đây
                </span>
              </div>
              <div>
                <Label className="text-[11px] font-bold text-[#445267]">Tên cơ sở / Hộ kinh doanh</Label>
                <Input
                  value={businessInfo.unitName}
                  onChange={(e) => updateBusinessInfo({ unitName: e.target.value })}
                  placeholder="HỘ KINH DOANH LIMIT SPORTSWEAR"
                  className="mt-0.5 h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold text-[#445267]">Mã số thuế</Label>
                <Input
                  value={businessInfo.taxCode}
                  onChange={(e) => updateBusinessInfo({ taxCode: e.target.value })}
                  placeholder="Nhập mã số thuế..."
                  className="mt-0.5 h-8 text-xs font-semibold"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold text-[#445267]">Địa chỉ kinh doanh</Label>
                <Input
                  value={businessInfo.address}
                  onChange={(e) => updateBusinessInfo({ address: e.target.value })}
                  placeholder="Nhập địa chỉ..."
                  className="mt-0.5 h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold text-[#445267]">Người lập biểu</Label>
                <Input
                  value={businessInfo.preparedBy}
                  onChange={(e) => updateBusinessInfo({ preparedBy: e.target.value })}
                  placeholder="Người lập biểu"
                  className="mt-0.5 h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold text-[#445267]">Kế toán trưởng / Phụ trách</Label>
                <Input
                  value={businessInfo.accountant}
                  onChange={(e) => updateBusinessInfo({ accountant: e.target.value })}
                  placeholder="Kế toán"
                  className="mt-0.5 h-8 text-xs"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold text-[#445267]">Đại diện pháp luật / Chủ hộ</Label>
                <Input
                  value={businessInfo.representative}
                  onChange={(e) => updateBusinessInfo({ representative: e.target.value })}
                  placeholder="Chủ hộ kinh doanh"
                  className="mt-0.5 h-8 text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <Label className="text-[11px] font-bold text-[#445267]">Ngày ký ghi trên sổ</Label>
                <Input
                  value={businessInfo.signDate}
                  onChange={(e) => updateBusinessInfo({ signDate: e.target.value })}
                  placeholder="Ví dụ: Ngày 31 tháng 12 năm 2026 (Để trống sẽ lấy ngày in thực tế)"
                  className="mt-0.5 h-8 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Live Print Preview Container */}
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-300 bg-slate-100 p-4 sm:p-6">
          <div
            id="printable-cash-book-layout"
            className="mx-auto min-w-[720px] max-w-[850px] bg-white p-8 shadow-md"
            style={{ fontFamily: "'Times New Roman', Times, serif", color: "#000" }}
          >
            {/* Header: Unit info and Form code */}
            <table className="header-table" style={{ width: "100%", borderCollapse: "collapse", marginBottom: "16px" }}>
              <tbody>
                <tr>
                  <td style={{ verticalAlign: "top", textAlign: "left", width: "60%" }}>
                    <div style={{ fontSize: "13px", lineHeight: "1.4" }}>
                      <div style={{ fontWeight: "bold", textTransform: "uppercase" }}>
                        Đơn vị: {businessInfo.unitName || "HỘ KINH DOANH LIMIT SPORTSWEAR"}
                      </div>
                      <div>
                        Mã số thuế: <strong>{businessInfo.taxCode || "...................................................."}</strong>
                      </div>
                      <div>
                        Địa chỉ: {businessInfo.address || "...................................................................."}
                      </div>
                    </div>
                  </td>
                  <td style={{ verticalAlign: "top", textAlign: "center", width: "40%" }}>
                    <div style={{ fontSize: "12px", fontStyle: "italic", lineHeight: "1.35" }}>
                      <strong style={{ fontSize: "13px", fontStyle: "normal", display: "block", marginBottom: "2px" }}>
                        {formCode}
                      </strong>
                      (Ban hành kèm theo Thông tư số 88/2021/TT-BTC
                      <br />
                      ngày 08/10/2021 của Bộ Tài chính)
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Book Title */}
            <div style={{ textAlign: "center", margin: "18px 0 14px 0" }}>
              <h1 style={{ fontSize: "18px", fontWeight: "bold", textTransform: "uppercase", margin: "0 0 4px 0" }}>
                {bookTitle}
              </h1>
              <p style={{ fontSize: "13.5px", fontStyle: "italic", margin: 0 }}>
                Kỳ: {periodLabel}
              </p>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px", fontStyle: "italic", marginBottom: "6px" }}>
              <span>{bookType === "Thu" ? "Ghi chú: Doanh thu không bao gồm phí vận chuyển (tiền ship)." : ""}</span>
              <span>Đơn vị tính: Đồng Việt Nam (VND)</span>
            </div>

            {/* DATA TABLE: SỔ THU (S2-HKD) */}
            {bookType === "Thu" && (
              <>
                <table
                  className="data-table"
                  style={{ width: "100%", borderCollapse: "collapse", marginBottom: "12px", fontSize: "12px" }}
                >
                  <thead>
                    <tr style={{ backgroundColor: "#f2f2f2" }}>
                      <th style={{ border: "1px solid #000", padding: "6px 4px", width: "35px" }}>STT</th>
                      <th style={{ border: "1px solid #000", padding: "6px 4px", width: "85px" }}>Ngày ghi sổ</th>
                      <th style={{ border: "1px solid #000", padding: "6px 4px", width: "90px" }}>Số CT</th>
                      <th style={{ border: "1px solid #000", padding: "6px 4px", width: "85px" }}>Ngày CT</th>
                      <th style={{ border: "1px solid #000", padding: "6px 6px" }}>Diễn giải nội dung thu</th>
                      <th style={{ border: "1px solid #000", padding: "6px 6px", width: "130px" }}>Đối tượng nộp / Kênh</th>
                      <th style={{ border: "1px solid #000", padding: "6px 6px", width: "120px" }}>Nhóm hàng hóa</th>
                      <th style={{ border: "1px solid #000", padding: "6px 6px", width: "115px", textAlign: "right" }}>Số tiền (VNĐ)</th>
                    </tr>
                    <tr style={{ backgroundColor: "#fafafa", fontStyle: "italic", fontSize: "11px", textAlign: "center" }}>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>A</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>B</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>C</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>D</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>E</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>F</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>G</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>1</td>
                    </tr>
                  </thead>
                  <tbody>
                    {thuRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ border: "1px solid #000", padding: "18px", textAlign: "center", fontStyle: "italic" }}>
                          Không có phát sinh doanh thu trong kỳ này.
                        </td>
                      </tr>
                    ) : (
                      thuRows.map((row, idx) => {
                        const amt = rowAmount(row);
                        return (
                          <tr key={row.id}>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center" }}>{idx + 1}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center" }}>{formatDateVN(row.transactionDate)}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center", fontFamily: "monospace" }}>{row.reference || `PT-${String(row.id).padStart(4, "0")}`}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center" }}>{formatDateVN(row.transactionDate)}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px" }}>{row.note || row.category || "Thu tiền bán hàng"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px" }}>{row.partner || "Khách lẻ"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px" }}>{row.category || "Thời trang thể thao"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px", textAlign: "right", fontWeight: "bold" }}>{formatVND(amt)}</td>
                          </tr>
                        );
                      })
                    )}
                    {/* Summary row */}
                    <tr style={{ fontWeight: "bold", backgroundColor: "#f9f9f9" }}>
                      <td colSpan={7} style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "center", textTransform: "uppercase" }}>
                        Cộng số phát sinh thu trong kỳ:
                      </td>
                      <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right", fontSize: "13px" }}>
                        {formatVND(totalThu)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div style={{ margin: "8px 0 16px 0", fontSize: "13px", fontStyle: "italic" }}>
                  - Số tiền bằng chữ: <strong>{numberToVietnameseWords(totalThu)}</strong>
                </div>
              </>
            )}

            {/* DATA TABLE: SỔ CHI (S3-HKD) */}
            {bookType === "Chi" && (
              <>
                <table
                  className="data-table"
                  style={{ width: "100%", borderCollapse: "collapse", marginBottom: "12px", fontSize: "12px" }}
                >
                  <thead>
                    <tr style={{ backgroundColor: "#f2f2f2" }}>
                      <th style={{ border: "1px solid #000", padding: "6px 4px", width: "35px" }}>STT</th>
                      <th style={{ border: "1px solid #000", padding: "6px 4px", width: "85px" }}>Ngày ghi sổ</th>
                      <th style={{ border: "1px solid #000", padding: "6px 4px", width: "90px" }}>Số CT</th>
                      <th style={{ border: "1px solid #000", padding: "6px 4px", width: "85px" }}>Ngày CT</th>
                      <th style={{ border: "1px solid #000", padding: "6px 6px" }}>Diễn giải nội dung chi phí</th>
                      <th style={{ border: "1px solid #000", padding: "6px 6px", width: "130px" }}>Đơn vị / Người nhận tiền</th>
                      <th style={{ border: "1px solid #000", padding: "6px 6px", width: "120px" }}>Nhóm chi phí</th>
                      <th style={{ border: "1px solid #000", padding: "6px 6px", width: "115px", textAlign: "right" }}>Số tiền (VNĐ)</th>
                    </tr>
                    <tr style={{ backgroundColor: "#fafafa", fontStyle: "italic", fontSize: "11px", textAlign: "center" }}>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>A</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>B</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>C</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>D</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>E</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>F</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>G</td>
                      <td style={{ border: "1px solid #000", padding: "3px" }}>1</td>
                    </tr>
                  </thead>
                  <tbody>
                    {chiRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ border: "1px solid #000", padding: "18px", textAlign: "center", fontStyle: "italic" }}>
                          Không có phát sinh chi phí trong kỳ này.
                        </td>
                      </tr>
                    ) : (
                      chiRows.map((row, idx) => {
                        const amt = rowAmount(row);
                        return (
                          <tr key={row.id}>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center" }}>{idx + 1}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center" }}>{formatDateVN(row.transactionDate)}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center", fontFamily: "monospace" }}>{row.reference || `PC-${String(row.id).padStart(4, "0")}`}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center" }}>{formatDateVN(row.transactionDate)}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px" }}>{row.note || row.category || "Chi phí hoạt động"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px" }}>{row.partner || "Nhà cung cấp"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px" }}>{row.category || "Chi phí kinh doanh"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px", textAlign: "right", fontWeight: "bold" }}>{formatVND(amt)}</td>
                          </tr>
                        );
                      })
                    )}
                    {/* Summary row */}
                    <tr style={{ fontWeight: "bold", backgroundColor: "#f9f9f9" }}>
                      <td colSpan={7} style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "center", textTransform: "uppercase" }}>
                        Cộng số phát sinh chi trong kỳ:
                      </td>
                      <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right", fontSize: "13px" }}>
                        {formatVND(totalChi)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div style={{ margin: "8px 0 16px 0", fontSize: "13px", fontStyle: "italic" }}>
                  - Số tiền bằng chữ: <strong>{numberToVietnameseWords(totalChi)}</strong>
                </div>
              </>
            )}

            {/* DATA TABLE: SỔ QUỸ (S1-HKD) */}
            {bookType === "Quỹ" && (
              <>
                <table
                  className="data-table"
                  style={{ width: "100%", borderCollapse: "collapse", marginBottom: "12px", fontSize: "12px" }}
                >
                  <thead>
                    <tr style={{ backgroundColor: "#f2f2f2" }}>
                      <th rowSpan={2} style={{ border: "1px solid #000", padding: "5px 4px", width: "35px" }}>STT</th>
                      <th rowSpan={2} style={{ border: "1px solid #000", padding: "5px 4px", width: "85px" }}>Ngày tháng</th>
                      <th colSpan={2} style={{ border: "1px solid #000", padding: "4px" }}>Số chứng từ</th>
                      <th rowSpan={2} style={{ border: "1px solid #000", padding: "5px 6px" }}>Diễn giải</th>
                      <th colSpan={3} style={{ border: "1px solid #000", padding: "4px" }}>Số tiền (VNĐ)</th>
                    </tr>
                    <tr style={{ backgroundColor: "#f2f2f2" }}>
                      <th style={{ border: "1px solid #000", padding: "4px", width: "75px" }}>Thu</th>
                      <th style={{ border: "1px solid #000", padding: "4px", width: "75px" }}>Chi</th>
                      <th style={{ border: "1px solid #000", padding: "4px", width: "105px", textAlign: "right" }}>Thu</th>
                      <th style={{ border: "1px solid #000", padding: "4px", width: "105px", textAlign: "right" }}>Chi</th>
                      <th style={{ border: "1px solid #000", padding: "4px", width: "115px", textAlign: "right" }}>Tồn quỹ</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ fontStyle: "italic", backgroundColor: "#fdfefe" }}>
                      <td style={{ border: "1px solid #000", textAlign: "center" }}>-</td>
                      <td style={{ border: "1px solid #000", textAlign: "center" }}>-</td>
                      <td style={{ border: "1px solid #000", textAlign: "center" }}>-</td>
                      <td style={{ border: "1px solid #000", textAlign: "center" }}>-</td>
                      <td style={{ border: "1px solid #000", fontWeight: "bold" }}>Số dư tồn đầu kỳ</td>
                      <td style={{ border: "1px solid #000", textAlign: "right" }}>-</td>
                      <td style={{ border: "1px solid #000", textAlign: "right" }}>-</td>
                      <td style={{ border: "1px solid #000", textAlign: "right", fontWeight: "bold" }}>{formatVND(openingBalance)}</td>
                    </tr>
                    {(() => {
                      let currentBalance = openingBalance;
                      return quyRows.map((row, idx) => {
                        const isThu = row.type === "Thu";
                        const amt = rowAmount(row);
                        if (isThu) currentBalance += amt;
                        else currentBalance -= amt;

                        return (
                          <tr key={row.id}>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center" }}>{idx + 1}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center" }}>{formatDateVN(row.transactionDate)}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center", fontFamily: "monospace" }}>{isThu ? row.reference || `PT-${row.id}` : "-"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 4px", textAlign: "center", fontFamily: "monospace" }}>{!isThu ? row.reference || `PC-${row.id}` : "-"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px" }}>{row.note || row.category || (isThu ? "Thu tiền bán hàng" : "Chi phí")}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px", textAlign: "right" }}>{isThu ? formatVND(amt) : "-"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px", textAlign: "right" }}>{!isThu ? formatVND(amt) : "-"}</td>
                            <td style={{ border: "1px solid #000", padding: "5px 6px", textAlign: "right", fontWeight: "bold" }}>{formatVND(currentBalance)}</td>
                          </tr>
                        );
                      });
                    })()}
                    {/* Totals for Quỹ */}
                    <tr style={{ fontWeight: "bold", backgroundColor: "#f9f9f9" }}>
                      <td colSpan={5} style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "center", textTransform: "uppercase" }}>
                        Cộng phát sinh trong kỳ:
                      </td>
                      <td style={{ border: "1px solid #000", padding: "6px 6px", textAlign: "right" }}>{formatVND(totalThu)}</td>
                      <td style={{ border: "1px solid #000", padding: "6px 6px", textAlign: "right" }}>{formatVND(totalChi)}</td>
                      <td style={{ border: "1px solid #000", padding: "6px 6px", textAlign: "right" }}>-</td>
                    </tr>
                    <tr style={{ fontWeight: "bold", backgroundColor: "#f0f7fd" }}>
                      <td colSpan={5} style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "center", textTransform: "uppercase" }}>
                        Số dư tồn cuối kỳ:
                      </td>
                      <td colSpan={2} style={{ border: "1px solid #000", padding: "6px 6px", textAlign: "center" }}>-</td>
                      <td style={{ border: "1px solid #000", padding: "6px 6px", textAlign: "right", fontSize: "13px", color: "#0c4a6e" }}>
                        {formatVND(openingBalance + totalThu - totalChi)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div style={{ margin: "8px 0 16px 0", fontSize: "13px", fontStyle: "italic" }}>
                  - Số tiền tồn quỹ cuối kỳ bằng chữ: <strong>{numberToVietnameseWords(Math.max(0, openingBalance + totalThu - totalChi))}</strong>
                </div>
              </>
            )}

            {/* Signatures Section */}
            <div className="signature-section" style={{ marginTop: "24px", pageBreakInside: "avoid" }}>
              <div className="sig-date" style={{ textAlign: "right", fontStyle: "italic", fontSize: "12.5px", marginBottom: "8px", paddingRight: "25px" }}>
                {displaySignDate}
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td style={{ width: "33.33%", textAlign: "center", verticalAlign: "top", border: "none" }}>
                      <div className="sig-title" style={{ fontWeight: "bold", fontSize: "13px" }}>NGƯỜI LẬP BIỂU</div>
                      <div className="sig-note" style={{ fontSize: "11px", fontStyle: "italic", marginBottom: "65px" }}>(Ký, họ tên)</div>
                      <div className="sig-name" style={{ fontWeight: "bold", fontSize: "13px" }}>{businessInfo.preparedBy || "Người lập biểu"}</div>
                    </td>
                    <td style={{ width: "33.33%", textAlign: "center", verticalAlign: "top", border: "none" }}>
                      <div className="sig-title" style={{ fontWeight: "bold", fontSize: "13px" }}>KẾ TOÁN TRƯỞNG</div>
                      <div className="sig-note" style={{ fontSize: "11px", fontStyle: "italic", marginBottom: "65px" }}>(Ký, họ tên)</div>
                      <div className="sig-name" style={{ fontWeight: "bold", fontSize: "13px" }}>{businessInfo.accountant || "Kế toán"}</div>
                    </td>
                    <td style={{ width: "33.33%", textAlign: "center", verticalAlign: "top", border: "none" }}>
                      <div className="sig-title" style={{ fontWeight: "bold", fontSize: "13px" }}>CHỦ HỘ KINH DOANH</div>
                      <div className="sig-note" style={{ fontSize: "11px", fontStyle: "italic", marginBottom: "65px" }}>(Ký, họ tên, đóng dấu nếu có)</div>
                      <div className="sig-name" style={{ fontWeight: "bold", fontSize: "13px" }}>{businessInfo.representative || "Chủ hộ kinh doanh"}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
