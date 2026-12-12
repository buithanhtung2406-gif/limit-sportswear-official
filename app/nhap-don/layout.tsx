import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cổng nhập đơn nhân viên · LIMIT SPORTSWEAR",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function StaffLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
