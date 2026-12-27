"use client";

import { useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ColorSizeCount, TopProduct, TopProductsChart } from "@/lib/top-products";

const colors = ["#0284c7", "#38bdf8", "#f59e0b", "#10b981", "#8b5cf6", "#f43f5e", "#0f766e", "#a16207", "#6366f1", "#64748b"];

const SHORT_LIST = 3;
const COLLAPSED_KEY = "limit-top-products-collapsed";
const COLLAPSED_EVENT = "limit-top-products-collapsed-change";

// Nhớ lựa chọn thu gọn trên từng máy.
function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}
function subscribeCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(COLLAPSED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
function saveCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {}
  window.dispatchEvent(new Event(COLLAPSED_EVENT));
}

function ColorSizeList({ items }: { items: ColorSizeCount[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span key={`${item.color}|${item.size}`} className="whitespace-nowrap rounded-lg border border-[#d8eef9] bg-white px-2 py-0.5 text-sm">
          {item.color} – {item.size}: <b>{item.quantity}</b>
        </span>
      ))}
    </span>
  );
}

export function TopProducts({ products, missingSkuQuantity, type, pending }: {
  products: TopProduct[];
  missingSkuQuantity: number;
  type: TopProductsChart;
  pending: boolean;
}) {
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const [showAll, setShowAll] = useState(false);
  const isList = type === "cards" || type === "table";
  const visible = isList && !showAll ? products.slice(0, SHORT_LIST) : products;
  const best = products[0];
  return (
    <section aria-label="Mẫu bán chạy" className="rounded-3xl border border-[#d8eef9] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold">Mẫu bán chạy</h2>
          <p className="mt-1 text-sm text-[#64748b]">
            {collapsed
              ? !pending && best
                ? `Đứng đầu: ${best.sku} — ${best.name} · ${best.quantity} sản phẩm`
                : "Đang thu gọn"
              : `Xếp theo số lượng bán trong kỳ đang xem, không tính đơn hủy và hoàn${isList ? " · mỗi ô là màu – size: số đã bán" : ""}`}
          </p>
        </div>
        <Button variant="outline" size="sm" className="shrink-0" aria-expanded={!collapsed} aria-controls="top-products-content" onClick={() => saveCollapsed(!collapsed)}>
          {collapsed ? <ChevronDown /> : <ChevronUp />}
          {collapsed ? "Mở rộng" : "Thu gọn"}
        </Button>
      </div>
      <div id="top-products-content" hidden={collapsed} className="mt-5">
        {pending || !products.length ? (
          <p className="rounded-xl bg-[#f0f9ff] p-8 text-center text-sm text-[#64748b]">
            {pending ? "Số liệu chưa sẵn sàng." : "Chưa có mẫu nào được bán trong kỳ."}
          </p>
        ) : type === "table" ? (
          <ProductTable products={visible} />
        ) : type === "bar" ? (
          <ProductBars products={products} />
        ) : type === "pie" ? (
          <ProductPie products={products} />
        ) : (
          <ProductRanking products={visible} />
        )}
        {!pending && isList && products.length > SHORT_LIST && (
          <Button variant="ghost" size="sm" className="mt-3" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
            {showAll ? `Chỉ xem ${SHORT_LIST} mẫu đầu` : `Xem thêm ${products.length - SHORT_LIST} mẫu`}
          </Button>
        )}
        {!pending && missingSkuQuantity > 0 && (
          <p className="mt-3 text-sm text-[#b44b08]">
            {missingSkuQuantity} sản phẩm chưa có mã hàng nên chưa được xếp hạng.
          </p>
        )}
      </div>
    </section>
  );
}

function ProductRanking({ products }: { products: TopProduct[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const highest = products[0].quantity;
  return (
    <ol className="space-y-2">
      {products.map((product, index) => {
        const open = expanded === product.sku;
        return (
          <li key={product.sku} className="rounded-2xl bg-[#f0f9ff]">
            <div className="grid grid-cols-[2rem_1fr_auto] items-center gap-x-3 gap-y-3 p-4">
              <span className="text-lg font-black text-[#0284c7]">{index + 1}</span>
              <span className="min-w-0">
                <span className="block font-bold">{product.sku} — {product.name}</span>
                <span className="mt-2 block h-2 overflow-hidden rounded-full bg-white">
                  <span className="block h-full rounded-full bg-[#38bdf8]" style={{ width: `${(product.quantity / highest) * 100}%` }} />
                </span>
              </span>
              <span className="text-right">
                <b className="block text-lg">{product.quantity} sản phẩm</b>
                <span className="text-sm text-[#64748b]">{product.orders} đơn</span>
              </span>
              <div className="col-span-3 sm:col-span-2 sm:col-start-2">
                <ColorSizeList items={product.colorSizes} />
                {product.variants.length > product.colorSizes.length && (
                  <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? null : product.sku)} className="mt-2 text-sm font-semibold text-[#0369a1] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500">
                    {open ? "Ẩn chi tiết set và món lẻ" : "Tách riêng set và món lẻ"}
                  </button>
                )}
              </div>
            </div>
            {open && (
              <ul className="grid gap-x-6 gap-y-2 px-4 pb-4 pl-[3.75rem] text-sm sm:grid-cols-2">
                {product.variants.map((variant) => (
                  <li key={variant.label} className="flex justify-between gap-3 border-t border-[#d8eef9] pt-2">
                    <span>{variant.label}</span>
                    <b>{variant.quantity}</b>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ProductTable({ products }: { products: TopProduct[] }) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Hạng</TableHead>
            <TableHead>Mã / Sản phẩm</TableHead>
            <TableHead className="text-right">Đã bán</TableHead>
            <TableHead className="text-right">Số đơn</TableHead>
            <TableHead>Màu – size: số đã bán</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((product, index) => (
            <TableRow key={product.sku}>
              <TableCell className="font-black">{index + 1}</TableCell>
              <TableCell className="font-bold">{product.sku} — {product.name}</TableCell>
              <TableCell className="text-right text-lg font-black">{product.quantity}</TableCell>
              <TableCell className="text-right">{product.orders}</TableCell>
              <TableCell className="min-w-72 whitespace-normal"><ColorSizeList items={product.colorSizes} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const tooltip = (
  <Tooltip
    formatter={(value) => [`${value} sản phẩm`, "Đã bán"]}
    labelFormatter={(label, payload) => {
      const product = payload?.[0]?.payload as TopProduct | undefined;
      return product ? `${product.sku} — ${product.name}` : label;
    }}
  />
);

function ProductBars({ products }: { products: TopProduct[] }) {
  return (
    <div className="min-w-0" style={{ height: products.length * 48 + 40 }} role="img" aria-label="Biểu đồ cột mẫu bán chạy">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={products} layout="vertical" margin={{ top: 0, right: 36, left: 0, bottom: 0 }} accessibilityLayer>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0f2fe" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
          <YAxis type="category" dataKey="sku" width={90} tick={{ fontSize: 12 }} />
          {tooltip}
          <Bar dataKey="quantity" name="Đã bán" fill="#38bdf8" radius={[0, 7, 7, 0]} maxBarSize={30}>
            <LabelList dataKey="quantity" position="right" fontSize={12} fontWeight={700} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ProductPie({ products }: { products: TopProduct[] }) {
  return (
    <div className="h-80 min-w-0" role="img" aria-label="Biểu đồ tròn mẫu bán chạy">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={products} dataKey="quantity" nameKey="sku" outerRadius={95} label={({ payload, value }) => `${(payload as TopProduct).sku}: ${value}`}>
            {products.map((product, index) => <Cell key={product.sku} fill={colors[index % colors.length]} />)}
          </Pie>
          <Tooltip formatter={(value, _name, item) => { const product = item.payload as TopProduct; return [`${value} sản phẩm`, `${product.sku} — ${product.name}`]; }} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
