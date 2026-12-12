"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardPaste,
  LogOut,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast, Toaster } from "sonner";
import {
  parseOrderMessage,
  parserIdentityKey,
  parserProductPriceKey,
  type ParsedOrderDraft,
  type ParserComboRule,
} from "@/lib/order-message-parser";

type NamedOption = { id: string; name: string };
type StaffCatalogRow = { id: number; sku: string; name: string; price: number };
type StaffProduct = {
  id: number;
  sku: string;
  name: string;
  salePrice: number;
  stock: number;
};
type StaffInventoryRow = {
  snapshotDate: string;
  sku: string;
  itemType: string;
  color: string;
  sizeS: number;
  sizeM: number;
  sizeL: number;
  freeSize: number;
  oversize: number;
  total: number;
};
type OrderDraftItem = {
  productId: number;
  sku: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
};
type StaffRecentOrder = {
  id: number;
  code: string;
  orderDate: string;
  customerName: string;
  salesChannel: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  items?: Array<{
    sku: string;
    productName: string;
    color: string;
    size: string;
    quantity: number;
  }>;
  totalAmount: number;
  deliveryStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  shippingProvider: string;
};
type StaffPortalData = {
  ok: boolean;
  mode: "admin" | "staff";
  todayDate: string;
  latestSnapshot: string;
  catalogRows: StaffCatalogRow[];
  products: StaffProduct[];
  inventoryRows: StaffInventoryRow[];
  comboRules: ParserComboRule[];
  orderChannels: NamedOption[];
  shippingProviders: NamedOption[];
  recentOrders: StaffRecentOrder[];
};

const money = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

function SelectBox(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 ${props.className || ""}`}
    />
  );
}

export function StaffOrderPortal() {
  const [data, setData] = useState<StaffPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Order form states
  const [orderDate, setOrderDate] = useState("");
  const [salesChannel, setSalesChannel] = useState("");
  const [customerName, setCustomerName] = useState("Khách lẻ");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [shippingProvider, setShippingProvider] = useState("");
  const [trackingCode, setTrackingCode] = useState("");
  const [shippingFee, setShippingFee] = useState("");
  const [shippingNote, setShippingNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [deliveryStatus, setDeliveryStatus] = useState("Chờ lấy hàng");
  const [paymentStatus, setPaymentStatus] = useState("Chờ COD");
  const [discountType, setDiscountType] = useState("none");
  const [discountValue, setDiscountValue] = useState(0);
  const [surcharge, setSurcharge] = useState(0);

  // Item builder states
  const [productKey, setProductKey] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [itemQuantity, setItemQuantity] = useState(1);
  const [items, setItems] = useState<OrderDraftItem[]>([]);

  // Quick paste
  const [quickText, setQuickText] = useState("");
  const [quickDraft, setQuickDraft] = useState<ParsedOrderDraft | null>(null);
  const [lastCreatedCode, setLastCreatedCode] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/store?view=staff", { cache: "no-store" });
      if (res.status === 401) {
        window.location.replace("/nhap-don/dang-nhap");
        return;
      }
      const json = (await res.json()) as StaffPortalData & { error?: string };
      if (!res.ok) {
        toast.error(json.error || "Không tải được dữ liệu nhập đơn.");
        return;
      }
      setData(json);
      setOrderDate((prev) => prev || json.todayDate);
      setSalesChannel(
        (prev) => prev || json.orderChannels[0]?.name || "Tại cửa hàng",
      );
      setShippingProvider(
        (prev) => prev || json.shippingProviders[0]?.name || "SPX",
      );
    } catch {
      toast.error("Lỗi kết nối máy chủ. Hãy tải lại trang.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const rules = useMemo(() => data?.comboRules || [], [data]);

  const choices = useMemo(() => {
    if (!data) return [];
    const rawChoices = [
      ...new Map(
        [
          ...data.inventoryRows
            .filter(
              (row) => !data.catalogRows.some((item) => item.sku === row.sku),
            )
            .map((row) => ({
              sku: row.sku,
              name:
                row.itemType ||
                data.catalogRows.find((item) => item.sku === row.sku)?.name ||
                "Sản phẩm",
              price:
                data.catalogRows.find(
                  (item) =>
                    parserProductPriceKey(item.sku, item.name, rules) ===
                    parserProductPriceKey(row.sku, row.itemType, rules),
                )?.price ??
                data.products.find((product) => product.sku === row.sku)
                  ?.salePrice ??
                0,
            })),
          ...data.catalogRows.map((row) => ({
            sku: row.sku,
            name: row.name,
            price: row.price,
          })),
        ].map((c) => [parserIdentityKey(c.sku, c.name), c]),
      ).values(),
    ];

    const map = new Map(
      rawChoices.map((c) => [parserIdentityKey(c.sku, c.name), c]),
    );

    const setDefinitions: Record<string, string[]> = {
      S001: ["Set ba lỗ chân váy", "Ba lỗ", "Chân váy"],
      S002: ["Full set", "Áo", "Quần", "Bra"],
      S003: ["Full set", "Áo", "Quần"],
    };
    for (const rule of rules) {
      const label =
        rule.sku.toUpperCase() === "S001" &&
        (!rule.fullSetLabel || rule.fullSetLabel === "Full set")
          ? "Set ba lỗ chân váy"
          : rule.fullSetLabel || "Full set";
      setDefinitions[rule.sku] = [label, ...rule.components.map((c) => c.name)];
    }

    for (const [sku, components] of Object.entries(setDefinitions)) {
      const hasSku =
        data.inventoryRows.some((r) => r.sku === sku) ||
        data.catalogRows.some((r) => r.sku === sku);
      if (!hasSku) continue;
      const defaultPrice =
        data.catalogRows.find(
          (r) =>
            r.sku === sku &&
            parserProductPriceKey(r.sku, r.name, rules) === `${sku}:full-set`,
        )?.price ??
        data.catalogRows.find((r) => r.sku === sku)?.price ??
        data.products.find((p) => p.sku === sku)?.salePrice ??
        0;

      for (const comp of components) {
        const compKey = parserProductPriceKey(sku, comp, rules);
        const already = [...map.values()].some(
          (ex) =>
            ex.sku.trim().toUpperCase() === sku.trim().toUpperCase() &&
            parserProductPriceKey(ex.sku, ex.name, rules) === compKey,
        );
        if (already) continue;
        const idKey = parserIdentityKey(sku, comp);
        if (!map.has(idKey)) {
          const price =
            data.catalogRows.find(
              (r) => parserProductPriceKey(r.sku, r.name, rules) === compKey,
            )?.price ?? (compKey === `${sku}:full-set` ? defaultPrice : 0);
          map.set(idKey, { sku, name: comp, price });
        }
      }
    }

    return [...map.values()];
  }, [data, rules]);

  const [selectedSku, selectedName] = productKey.split("|||");
  const selectedPriceKey = parserProductPriceKey(
    selectedSku || "",
    selectedName || "",
    rules,
  );

  const selectedUnitPrice = useMemo(() => {
    if (!selectedSku || !selectedName) return 0;
    return (
      choices.find(
        (c) =>
          parserIdentityKey(c.sku, c.name) ===
          parserIdentityKey(selectedSku, selectedName),
      )?.price ?? 0
    );
  }, [choices, selectedSku, selectedName]);

  const matchingRows = useMemo(() => {
    if (!data || !selectedSku) return [];
    return data.inventoryRows.filter((row) => {
      if (row.sku !== selectedSku) return false;
      const rowKey = parserProductPriceKey(row.sku, row.itemType, rules);
      const currentRule = rules.find(
        (r) => r.sku.toUpperCase() === selectedSku.toUpperCase(),
      );
      const isFullSet = selectedPriceKey === `${selectedSku}:full-set`;
      if (isFullSet && currentRule) {
        const fullSetKeys = currentRule.components
          .filter((c) => c.deductInFullSet !== false)
          .map((c) => `${currentRule.sku}:${c.key}`);
        if (fullSetKeys.includes(rowKey)) return true;
      }
      return selectedPriceKey === "S001:full-set"
        ? rowKey === "S001:ao" || rowKey === "S001:chan-vay"
        : selectedPriceKey === "S002:full-set"
          ? rowKey === "S002:ao" || rowKey === "S002:quan"
          : selectedPriceKey === "S003:full-set"
            ? rowKey === "S003:ao" || rowKey === "S003:quan"
            : rowKey === selectedPriceKey ||
              (!row.itemType.trim() &&
                data.catalogRows.filter((item) => item.sku === selectedSku)
                  .length === 1);
    });
  }, [data, selectedSku, selectedPriceKey, rules]);

  const colors = useMemo(
    () => [...new Set(matchingRows.map((row) => row.color).filter(Boolean))],
    [matchingRows],
  );

  const sizes = useMemo(() => {
    if (!selectedSku) return [];
    const colorRows = matchingRows.filter((row) => row.color === color);
    const opts = [
      { key: "sizeS", name: "S" },
      { key: "sizeM", name: "M" },
      { key: "sizeL", name: "L" },
      { key: "freeSize", name: "Free size" },
      { key: "oversize", name: "Oversize" },
    ] as const;

    return opts.filter((option) => {
      const currentRule = rules.find(
        (r) => r.sku.toUpperCase() === selectedSku.toUpperCase(),
      );
      const isFullSet = selectedPriceKey === `${selectedSku}:full-set`;
      if (!isFullSet) {
        return colorRows.some((row) => row[option.key] > 0);
      }
      const componentKeys = currentRule
        ? currentRule.components
            .filter((c) => c.deductInFullSet !== false)
            .map((c) => `${currentRule.sku}:${c.key}`)
        : selectedPriceKey === "S001:full-set"
          ? ["S001:ao", "S001:chan-vay"]
          : selectedPriceKey === "S002:full-set"
            ? ["S002:ao", "S002:quan"]
            : ["S003:ao", "S003:quan"];
      const components = componentKeys.map((key) =>
        colorRows.find(
          (row) => parserProductPriceKey(row.sku, row.itemType, rules) === key,
        ),
      );
      return Boolean(
        components.length > 0 &&
          components.every((row) => row && row[option.key] > 0),
      );
    });
  }, [matchingRows, color, selectedSku, selectedPriceKey, rules]);

  const resolveCartItemPrice = useCallback(
    (item: Pick<OrderDraftItem, "productId" | "sku" | "productName">) => {
      if (!data) return { price: 0, matched: false, error: "Chưa tải xong dữ liệu." };
      const skuUpper = item.sku.trim().toUpperCase();
      const sameSkuRows = data.catalogRows.filter(
        (row) => row.sku.trim().toUpperCase() === skuUpper,
      );
      const exact = sameSkuRows.find(
        (row) =>
          parserIdentityKey(row.sku, row.name) ===
          parserIdentityKey(item.sku, item.productName),
      );
      if (exact) return { price: exact.price, matched: true, error: "" };

      const targetKey = parserProductPriceKey(item.sku, item.productName, rules);
      const keyMatches = sameSkuRows.filter(
        (row) => parserProductPriceKey(row.sku, row.name, rules) === targetKey,
      );
      if (keyMatches.length === 1) {
        return { price: keyMatches[0].price, matched: true, error: "" };
      }
      if (sameSkuRows.length === 1) {
        const onlyRow = sameSkuRows[0];
        if (parserProductPriceKey(onlyRow.sku, onlyRow.name, rules) === targetKey) {
          return { price: onlyRow.price, matched: true, error: "" };
        }
        return {
          price: 0,
          matched: false,
          error: `Không khớp tên "${item.productName}" trong bảng giá (chỉ có "${onlyRow.name}")`,
        };
      }
      if (sameSkuRows.length > 1) {
        return {
          price: 0,
          matched: false,
          error: `Mã ${skuUpper} có nhiều SP (${sameSkuRows.map((r) => r.name).join(", ")}) — hãy chọn đúng tên`,
        };
      }
      const fallbackProd = data.products.find(
        (p) => p.id === item.productId && p.sku.toUpperCase() === skuUpper,
      );
      if (fallbackProd) {
        return { price: fallbackProd.salePrice, matched: true, error: "" };
      }
      return {
        price: 0,
        matched: false,
        error: `Chưa có giá cho ${skuUpper} · ${item.productName}`,
      };
    },
    [data, rules],
  );

  const cartTotal = items.reduce(
    (sum, item) => sum + resolveCartItemPrice(item).price * item.quantity,
    0,
  );
  const discountAmount =
    discountType === "percent"
      ? Math.min(cartTotal, Math.round((cartTotal * discountValue) / 100))
      : discountType === "amount"
        ? Math.min(cartTotal, discountValue)
        : 0;
  const customerShippingFee = Math.max(0, Number(shippingFee) || 0);
  const finalTotal = Math.max(
    0,
    cartTotal - discountAmount + surcharge + customerShippingFee,
  );

  const selectedProductId =
    data?.products.find((p) => p.sku === selectedSku)?.id ||
    data?.catalogRows.find((c) => c.sku === selectedSku)?.id ||
    1;

  const addItem = () => {
    if (!selectedSku || !selectedName || !color || !size) {
      toast.error("Hãy chọn đủ sản phẩm, màu và size.");
      return;
    }
    if (!Number.isInteger(itemQuantity) || itemQuantity < 1) {
      toast.error("Số lượng sản phẩm chưa hợp lệ.");
      return;
    }
    setItems((current) => {
      const idx = current.findIndex(
        (it) =>
          it.productId === selectedProductId &&
          parserIdentityKey(it.sku, it.productName) ===
            parserIdentityKey(selectedSku, selectedName) &&
          it.color === color &&
          it.size === size,
      );
      if (idx < 0) {
        return [
          ...current,
          {
            productId: selectedProductId,
            sku: selectedSku,
            productName: selectedName,
            color,
            size,
            quantity: itemQuantity,
          },
        ];
      }
      return current.map((it, i) =>
        i === idx ? { ...it, quantity: it.quantity + itemQuantity } : it,
      );
    });
    setProductKey("");
    setProductSearch("");
    setColor("");
    setSize("");
    setItemQuantity(1);
  };

  const handleQuickAnalyze = () => {
    if (!data) return;
    if (!quickText.trim()) {
      toast.error("Hãy dán tin nhắn báo đơn từ Zalo vào ô trước.");
      return;
    }
    const parsed = parseOrderMessage(quickText, {
      products: data.products.map((p) => ({ ...p, color: "", size: "" })),
      inventoryRows: data.inventoryRows,
      catalogRows: data.catalogRows,
      comboRules: rules,
      orderChannels: data.orderChannels,
      shippingProviders: data.shippingProviders,
      defaultChannel: salesChannel || data.orderChannels[0]?.name || "Tại cửa hàng",
    });
    setQuickDraft(parsed);

    if (parsed.customerName) setCustomerName(parsed.customerName);
    if (parsed.phone) setPhone(parsed.phone);
    if (parsed.address) setAddress(parsed.address);
    if (parsed.salesChannel) {
      const matchedCh = data.orderChannels.find(
        (c) => c.name.toLocaleLowerCase("vi") === parsed.salesChannel.toLocaleLowerCase("vi"),
      );
      if (matchedCh) setSalesChannel(matchedCh.name);
    }
    if (parsed.shippingProvider) setShippingProvider(parsed.shippingProvider);
    setShippingFee(parsed.shippingFee ? String(parsed.shippingFee) : "");
    if (parsed.shippingNote) setShippingNote(parsed.shippingNote);
    setPaymentMethod(parsed.paymentMethod);
    setPaymentStatus(parsed.paymentStatus);

    const completeDraftItems: OrderDraftItem[] = [];
    let firstIncomplete: ParsedOrderDraft["items"][number] | null = null;

    for (const it of parsed.items) {
      const matchedChoice =
        choices.find(
          (c) =>
            c.sku.toUpperCase() === it.sku.toUpperCase() &&
            parserIdentityKey(c.sku, c.name) ===
              parserIdentityKey(it.sku, it.productName),
        ) ||
        choices.find(
          (c) =>
            c.sku.toUpperCase() === it.sku.toUpperCase() &&
            parserProductPriceKey(c.sku, c.name, rules) ===
              parserProductPriceKey(it.sku, it.productName, rules),
        );
      const canonicalName = matchedChoice?.name || it.productName;
      const canonicalProductId =
        data.products.find((p) => p.sku === it.sku)?.id ||
        data.catalogRows.find((c) => c.sku === it.sku)?.id ||
        it.productId ||
        1;

      if (
        it.complete &&
        it.priceMatched &&
        it.sku &&
        canonicalName &&
        it.color &&
        it.size
      ) {
        completeDraftItems.push({
          productId: canonicalProductId,
          sku: it.sku,
          productName: canonicalName,
          color: it.color,
          size: it.size,
          quantity: it.quantity,
        });
      } else if (!firstIncomplete) {
        firstIncomplete = { ...it, productName: canonicalName };
      }
    }

    setItems(completeDraftItems);
    if (firstIncomplete) {
      if (
        firstIncomplete.sku &&
        firstIncomplete.productName &&
        firstIncomplete.priceMatched
      ) {
        setProductSearch(`${firstIncomplete.sku} · ${firstIncomplete.productName}`);
        setProductKey(`${firstIncomplete.sku}|||${firstIncomplete.productName}`);
      } else {
        setProductSearch(firstIncomplete.sku || "");
        setProductKey("");
      }
      if (firstIncomplete.color) setColor(firstIncomplete.color);
      if (firstIncomplete.size) setSize(firstIncomplete.size);
      setItemQuantity(firstIncomplete.quantity || 1);
    }

    if (parsed.items.some((it) => !it.priceMatched)) {
      toast.error("Có sản phẩm chưa khớp đúng giá theo tên. Hãy kiểm tra và chọn đúng sản phẩm!");
    } else if (parsed.missingFields.length === 0) {
      toast.success("Đã bóc tách đủ thông tin đơn! Kiểm tra nhanh rồi bấm Lưu đơn hàng.");
    } else {
      toast.info(`Đã điền tự động các thông tin tìm thấy (còn ${parsed.missingFields.length} mục cần bổ sung).`);
    }
  };

  const resetForm = () => {
    setOrderDate(data?.todayDate || "");
    setCustomerName("Khách lẻ");
    setPhone("");
    setAddress("");
    setTrackingCode("");
    setShippingFee("");
    setShippingNote("");
    setPaymentMethod("COD");
    setDeliveryStatus("Chờ lấy hàng");
    setPaymentStatus("Chờ COD");
    setDiscountType("none");
    setDiscountValue(0);
    setSurcharge(0);
    setItems([]);
    setProductKey("");
    setProductSearch("");
    setColor("");
    setSize("");
    setItemQuantity(1);
    setQuickText("");
    setQuickDraft(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!data) return;

    const cleanDate = orderDate.trim() || data.todayDate;
    const cleanName = customerName.trim();
    const cleanPhone = phone
      .trim()
      .replace(/[\s.\-()]/g, "")
      .replace(/^\+84/, "0");
    const cleanAddress = address.trim();
    const cleanProvider =
      shippingProvider.trim() || data.shippingProviders[0]?.name || "";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      toast.error("Ngày đặt hàng chưa hợp lệ.");
      return;
    }
    if (!cleanName) {
      toast.error("Hãy nhập tên khách hàng.");
      return;
    }
    if (!/^0\d{8,10}$/.test(cleanPhone)) {
      toast.error("Số điện thoại chưa đúng định dạng (VD: 0912345678).");
      return;
    }
    if (!cleanAddress) {
      toast.error("Hãy nhập địa chỉ giao hàng.");
      return;
    }
    if (!items.length) {
      toast.error("Hãy thêm ít nhất một sản phẩm vào đơn hàng.");
      return;
    }
    const badPrice = items
      .map((item) => resolveCartItemPrice(item))
      .find((info) => !info.matched);
    if (badPrice) {
      toast.error(badPrice.error || "Có sản phẩm chưa khớp giá theo tên.");
      return;
    }
    if (!cleanProvider) {
      toast.error("Hãy chọn đơn vị vận chuyển.");
      return;
    }

    setSaving(true);
    try {
      const first = items[0];
      const res = await fetch("/api/store", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "staffCreateOrder",
          order: {
            customerName: cleanName,
            phone: cleanPhone,
            address: cleanAddress,
            salesChannel: salesChannel || data.orderChannels[0]?.name || "Tại cửa hàng",
            shippingProvider: cleanProvider,
            trackingCode: trackingCode.trim(),
            shippingFee: Number(shippingFee) || 0,
            shippingNote: shippingNote.trim(),
            productId: first.productId,
            sku: first.sku,
            productName: first.productName,
            color: first.color,
            size: first.size,
            quantity: first.quantity,
            items,
            orderDate: cleanDate,
            deliveryStatus,
            paymentStatus,
            paymentMethod,
            discountType,
            discountValue,
            surcharge,
          },
        }),
      });
      if (res.status === 401) {
        toast.error("Phiên đăng nhập nhân viên đã hết hạn.");
        window.location.replace("/nhap-don/dang-nhap");
        return;
      }
      const json = (await res.json()) as { ok?: boolean; code?: string; error?: string };
      if (!res.ok) {
        toast.error(json.error || "Không thể lưu đơn hàng.");
        return;
      }
      setLastCreatedCode(json.code || "");
      toast.success(`Đã lưu đơn ${json.code || ""} và đồng bộ về hệ thống chính!`);
      resetForm();
      await loadData();
    } catch {
      toast.error("Lỗi mạng khi lưu đơn. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <Toaster richColors position="top-right" />
      <header className="border-b bg-white px-4 py-3.5 shadow-xs sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-emerald-600 font-black text-white">
              LS
            </div>
            <div>
              <h1 className="text-base font-black text-slate-900 sm:text-lg">
                CỔNG NHẬP ĐƠN NHÂN VIÊN
              </h1>
              <p className="text-xs text-slate-500">
                LIMIT SPORTSWEAR · Chỉ nhập đơn mới · Đồng bộ trực tiếp về hệ thống chính
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {data?.mode === "admin" && (
              <Link
                href="/ke-toan"
                className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
              >
                ← Về trang Kế toán (Chủ shop)
              </Link>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadData()}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Tải lại tồn kho
            </Button>
            <a
              href="/api/staff/logout"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </a>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 p-4 sm:p-6 lg:grid-cols-[1.45fr_1fr]">
        <section className="space-y-5">
          {lastCreatedCode && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span>Đã lưu đơn hàng #{lastCreatedCode} thành công!</span>
              </div>
              <button
                type="button"
                onClick={() => setLastCreatedCode("")}
                className="text-xs font-semibold underline"
              >
                Ẩn
              </button>
            </div>
          )}

          {/* Quick Zalo Paste */}
          <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/60 p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-indigo-950">
                <ClipboardPaste className="h-4 w-4 text-indigo-600" />
                <span>Dán nhanh tin nhắn Zalo / Khách nhắn</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setQuickText(
                    "Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - S001 đen M - ship 30k COD",
                  )
                }
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Dán câu mẫu thử
              </button>
            </div>
            <textarea
              rows={3}
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="Dán tin nhắn khách đặt từ Zalo vào đây (VD: Chị Lan 0912345678 - 12 Cầu Giấy, Hà Nội - S001 đen size M - ship 30k COD)..."
              className="mt-2.5 w-full rounded-xl border border-indigo-200 bg-white p-2.5 text-xs leading-relaxed outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-200"
            />
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleQuickAnalyze}
                className="h-8 gap-1.5 bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Phân tích & Điền tự động
              </Button>
              {quickText && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickText("");
                    setQuickDraft(null);
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                >
                  Xóa tin nhắn
                </button>
              )}
            </div>
            {quickDraft && (
              <div
                className={`mt-2.5 rounded-xl border px-3 py-2 text-xs ${
                  quickDraft.missingFields.length === 0
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                {quickDraft.missingFields.length === 0 ? (
                  <p className="font-bold">
                    ✓ Đã nhận diện đủ: {quickDraft.customerName} · {quickDraft.phone} · {quickDraft.items.length} dòng SP · {quickDraft.paymentMethod}
                  </p>
                ) : (
                  <div>
                    <p className="font-bold">
                      ⚠ Cần kiểm tra / bổ sung thêm bên dưới:
                    </p>
                    <ul className="mt-1 list-disc pl-4 text-[11px]">
                      {quickDraft.missingFields.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <form
            noValidate
            onSubmit={handleSubmit}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
          >
            {/* Section 1: Customer */}
            <div className="space-y-3">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-emerald-800">
                1. Thông tin khách hàng & Kênh bán
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Kênh bán hàng</Label>
                  <SelectBox
                    value={salesChannel}
                    onChange={(e) => setSalesChannel(e.target.value)}
                  >
                    {(data?.orderChannels || []).map((ch) => (
                      <option key={ch.id} value={ch.name}>
                        {ch.name}
                      </option>
                    ))}
                  </SelectBox>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Ngày đặt hàng</Label>
                  <Input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Tên khách hàng</Label>
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Khách lẻ / Tên khách..."
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Số điện thoại</Label>
                  <Input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="VD: 0912345678"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs font-semibold">Địa chỉ giao hàng</Label>
                  <Input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Số nhà, đường, phường/xã, tỉnh/thành..."
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Products */}
            <div className="space-y-3 border-t pt-4">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-emerald-800">
                2. Sản phẩm trong đơn
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs font-semibold">
                    Chọn sản phẩm (gõ S001 / S002 / tên...)
                  </Label>
                  <Input
                    list="staff-product-options"
                    value={productSearch}
                    placeholder="Gõ mã hàng hoặc tên sản phẩm..."
                    onChange={(e) => {
                      const val = e.target.value;
                      setProductSearch(val);
                      const trimmedLower = val.trim().toLocaleLowerCase("vi");
                      const selected =
                        choices.find((c) => `${c.sku} · ${c.name}` === val) ||
                        choices.find(
                          (c) =>
                            c.sku.trim().toLocaleLowerCase("vi") === trimmedLower &&
                            parserProductPriceKey(c.sku, c.name, rules) ===
                              `${c.sku.trim().toUpperCase()}:full-set`,
                        ) ||
                        choices.find(
                          (c) =>
                            c.sku.trim().toLocaleLowerCase("vi") === trimmedLower,
                        );
                      setProductKey(
                        selected ? `${selected.sku}|||${selected.name}` : "",
                      );
                      setColor("");
                      setSize("");
                    }}
                  />
                  <datalist id="staff-product-options">
                    {choices.map((c) => (
                      <option
                        key={`${c.sku}|||${c.name}`}
                        value={`${c.sku} · ${c.name}`}
                      >
                        {money.format(c.price)}
                      </option>
                    ))}
                  </datalist>
                  {selectedName && (
                    <p className="text-xs font-semibold text-sky-700">
                      Giá theo mã + tên: {money.format(selectedUnitPrice)}
                    </p>
                  )}
                  {selectedName && !matchingRows.length && (
                    <p className="text-xs text-amber-700">
                      Chưa thấy tồn kho khớp sản phẩm này ở bảng kiểm kho gần nhất.
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Màu</Label>
                  <SelectBox
                    value={color}
                    onChange={(e) => {
                      setColor(e.target.value);
                      setSize("");
                    }}
                  >
                    <option value="">Chọn màu</option>
                    {colors.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </SelectBox>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Size còn hàng</Label>
                    <SelectBox
                      value={size}
                      onChange={(e) => setSize(e.target.value)}
                    >
                      <option value="">Chọn size</option>
                      {sizes.map((s) => (
                        <option key={s.name} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </SelectBox>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Số lượng</Label>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      value={itemQuantity}
                      onChange={(e) =>
                        setItemQuantity(Math.max(1, Number(e.target.value) || 1))
                      }
                    />
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={addItem}
                className="w-full gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
              >
                <Plus className="h-4 w-4" />
                Thêm sản phẩm vào đơn
              </Button>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span>
                    Giỏ hàng ({items.length} dòng ·{" "}
                    {items.reduce((s, it) => s + it.quantity, 0)} SP)
                  </span>
                  <span className="text-sky-700">{money.format(cartTotal)}</span>
                </div>
                {items.map((it, idx) => {
                  const pInfo = resolveCartItemPrice(it);
                  return (
                    <div
                      key={`${it.sku}-${it.productName}-${it.color}-${it.size}-${idx}`}
                      className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs shadow-2xs ${
                        pInfo.matched
                          ? "bg-white"
                          : "border border-red-300 bg-red-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">
                          {it.sku} · {it.productName}
                        </p>
                        <p className="text-slate-500">
                          {it.color} · Size {it.size} · SL {it.quantity} ·{" "}
                          <span className="font-semibold text-sky-700">
                            {money.format(pInfo.price)}
                          </span>
                        </p>
                        {!pInfo.matched && (
                          <p className="mt-0.5 font-semibold text-red-700">
                            ⚠ {pInfo.error}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setItems((cur) => cur.filter((_, i) => i !== idx))
                        }
                        className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Xóa món"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
                {!items.length && (
                  <p className="py-2 text-center text-xs text-slate-500">
                    Chưa có sản phẩm. Chọn sản phẩm, màu, size rồi bấm “Thêm sản phẩm vào đơn”.
                  </p>
                )}
              </div>
            </div>

            {/* Section 3: Shipping & Payment */}
            <div className="space-y-3 border-t pt-4">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-emerald-800">
                3. Vận chuyển & Thanh toán
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Đơn vị vận chuyển</Label>
                  <SelectBox
                    value={shippingProvider}
                    onChange={(e) => setShippingProvider(e.target.value)}
                  >
                    <option value="">Chọn đơn vị</option>
                    {(data?.shippingProviders || []).map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </SelectBox>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Mã vận đơn</Label>
                  <Input
                    value={trackingCode}
                    onChange={(e) => setTrackingCode(e.target.value)}
                    placeholder="Để trống nếu chưa có"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">
                    Phí giao hàng khách trả (COD / Grab)
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    value={shippingFee}
                    onChange={(e) => setShippingFee(e.target.value)}
                    placeholder="Để trống = 0 đ"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Ghi chú vận chuyển</Label>
                  <Input
                    value={shippingNote}
                    onChange={(e) => setShippingNote(e.target.value)}
                    placeholder="Không mút, giờ giao..."
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Giảm giá</Label>
                  <div className="flex gap-2">
                    <SelectBox
                      value={discountType}
                      onChange={(e) => {
                        setDiscountType(e.target.value);
                        setDiscountValue(0);
                      }}
                    >
                      <option value="none">Không giảm</option>
                      <option value="percent">Theo %</option>
                      <option value="amount">Theo tiền</option>
                    </SelectBox>
                    <Input
                      type="number"
                      min={0}
                      max={discountType === "percent" ? 100 : undefined}
                      step={discountType === "percent" ? "0.1" : "1"}
                      disabled={discountType === "none"}
                      value={discountValue}
                      onChange={(e) =>
                        setDiscountValue(Math.max(0, Number(e.target.value) || 0))
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Tiền cộng thêm</Label>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    value={surcharge}
                    onChange={(e) =>
                      setSurcharge(Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Phương thức TT</Label>
                  <SelectBox
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option>COD</option>
                    <option>Chuyển khoản</option>
                    <option>Tiền mặt</option>
                    <option>Thẻ</option>
                  </SelectBox>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Giao hàng</Label>
                    <SelectBox
                      value={deliveryStatus}
                      onChange={(e) => setDeliveryStatus(e.target.value)}
                    >
                      <option>Chờ lấy hàng</option>
                      <option>Đang giao</option>
                      <option>Đã giao</option>
                    </SelectBox>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Thanh toán</Label>
                    <SelectBox
                      value={paymentStatus}
                      onChange={(e) => setPaymentStatus(e.target.value)}
                    >
                      <option>Chờ COD</option>
                      <option>Chưa thanh toán</option>
                      <option>Đã thanh toán</option>
                    </SelectBox>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Tạm tính tiền hàng</span>
                  <b>{money.format(cartTotal)}</b>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-xs text-amber-700">
                    <span>Giảm giá</span>
                    <b>-{money.format(discountAmount)}</b>
                  </div>
                )}
                {customerShippingFee > 0 && (
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Phí ship khách trả</span>
                    <b>+{money.format(customerShippingFee)}</b>
                  </div>
                )}
                <div className="flex justify-between border-t border-emerald-200 pt-2 text-base font-black text-emerald-900">
                  <span>Tổng khách thanh toán</span>
                  <span>{money.format(finalTotal)}</span>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={saving}
                className="w-full bg-emerald-600 font-bold text-white hover:bg-emerald-700"
              >
                {saving ? "Đang lưu đơn hàng..." : "Lưu đơn hàng"}
              </Button>
            </div>
          </form>
        </section>

        {/* Right column: Today's orders entered */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Đơn đã nhập hôm nay
                </h2>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                {data?.recentOrders.length ?? 0} đơn
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {(data?.recentOrders || []).map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sky-800">
                      {ord.code}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-slate-600 shadow-2xs">
                      {ord.salesChannel}
                    </span>
                  </div>
                  <p className="mt-1 font-bold text-slate-900">
                    {ord.customerName}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {(ord.items?.length
                      ? ord.items
                      : [
                          {
                            sku: "",
                            productName: ord.productName,
                            color: ord.color,
                            size: ord.size,
                            quantity: ord.quantity,
                          },
                        ]
                    )
                      .map(
                        (it) =>
                          `${it.sku ? `${it.sku} · ` : ""}${it.productName} (${it.color} · ${it.size}) x${it.quantity}`,
                      )
                      .join(", ")}
                  </p>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-1.5 text-[11px] text-slate-500">
                    <span>
                      {ord.deliveryStatus} · {ord.paymentMethod}
                    </span>
                    <b className="text-emerald-800">
                      {money.format(ord.totalAmount)}
                    </b>
                  </div>
                </div>
              ))}
              {!loading && !(data?.recentOrders || []).length && (
                <p className="py-6 text-center text-xs text-slate-400">
                  Hôm nay chưa có đơn hàng nào được nhập.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
