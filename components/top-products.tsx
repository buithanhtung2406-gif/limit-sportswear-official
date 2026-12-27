"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { TopProduct, TopProductsChart } from "@/lib/top-products";

const colors = ["#0284c7", "#38bdf8", "#f59e0b", "#10b981", "#8b5cf6", "#f43f5e", "#0f766e", "#a16207", "#6366f1", "#64748b"];

export function TopProducts({ products, missingSkuQuantity, type, pending }: {
  products: TopProduct[];
  missingSkuQuantity: number;
  type: TopProductsChart;
  pending: boolean;
}) {
  return (
    <section aria-label="Mẫu bán chạy" className="rounded-3xl border border-[#d8eef9] bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-xl font-extrabold">Mẫu bán chạy</h2>
      <p className="mt-1 text-sm text-[#64748b]">
        Xếp theo số lượng bán trong kỳ đang xem, không tính đơn hủy và hoàn
        {type === "cards" && " · bấm vào một mẫu để xem màu và size"}
      </p>
      <div className="mt-5">
        {pending || !products.length ? (
          <p className="rounded-xl bg-[#f0f9ff] p-8 text-center text-sm text-[#64748b]">
            {pending ? "Số liệu chưa sẵn sàng." : "Chưa có mẫu nào được bán trong kỳ."}
          </p>
        ) : type === "table" ? (
          <ProductTable products={products} />
        ) : type === "bar" ? (
          <ProductBars products={products} />
        ) : type === "pie" ? (
          <ProductPie products={products} />
        ) : (
          <ProductRanking products={products} />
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
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setExpanded(open ? null : product.sku)}
              className="grid w-full grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-2xl p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
            >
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
            </button>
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
            <TableHead>Màu và size bán nhiều nhất</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((product, index) => (
            <TableRow key={product.sku}>
              <TableCell className="font-black">{index + 1}</TableCell>
              <TableCell className="font-bold">{product.sku} — {product.name}</TableCell>
              <TableCell className="text-right text-lg font-black">{product.quantity}</TableCell>
              <TableCell className="text-right">{product.orders}</TableCell>
              <TableCell>{product.variants[0] ? `${product.variants[0].label} (${product.variants[0].quantity})` : "—"}</TableCell>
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
