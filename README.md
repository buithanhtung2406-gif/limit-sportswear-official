# LIMIT SPORTSWEAR – trang quản lý bán hàng

Trang đang chạy trên Netlify với cơ sở dữ liệu PostgreSQL. Mỗi lần nhánh `main` có thay đổi, Netlify tự build và cập nhật web.

## Các trang

| Đường dẫn | Dùng để |
| --- | --- |
| `/` | Dashboard: doanh thu, đơn hàng, mẫu bán chạy, tồn kho |
| `/ke-toan` | Khu kế toán, cần đăng nhập |
| `/nhap-don` | Cổng nhập đơn cho nhân viên, có thể đặt mật khẩu trong khu kế toán |
| `/dang-nhap` | Đăng nhập khu kế toán |

## Thư mục

- `app/`: các trang và API; `app/api/store/route.ts` xử lý gần như toàn bộ dữ liệu
- `components/`: các phần giao diện; `components/ui/` là nút, bảng, hộp thoại dùng chung
- `lib/`: phần tính toán (đọc tin nhắn đơn, thuế, dòng tiền, SPX, Telegram...)
- `db/`, `netlify/database/migrations/`: kết nối và cấu trúc PostgreSQL
- `scripts/`: khôi phục dữ liệu từ bản sao lưu
- `tests/`: kiểm tra tự động

## Chạy trên máy

Cần Node.js 22.13 trở lên và một database PostgreSQL riêng để chạy thử, đã tạo bảng bằng tệp trong `netlify/database/migrations/`. Không dùng `DATABASE_URL` của web thật, vì mọi thay đổi sẽ ghi thẳng vào dữ liệu cửa hàng.

Tạo tệp `.env.local` (Git tự bỏ qua tệp này):

```
DATABASE_URL=postgres://...
ADMIN_PASSWORD=mat-khau-thu
ADMIN_SESSION_TOKEN=chuoi-ngau-nhien-dai-it-nhat-32-ky-tu
```

```sh
npm ci
npm run dev
```

## Kiểm tra trước khi đưa lên `main`

```sh
npx tsc --noEmit
npm test
npm run build
```

## Cấu hình trên Netlify

Đặt `ADMIN_PASSWORD`, `ADMIN_SESSION_TOKEN` và `DATABASE_URL` (hoặc `NETLIFY_DB_URL`) trong phần Environment variables. Không ghi các giá trị này vào Git.

## Sao lưu và khôi phục

Trong khu kế toán, bấm **Tải bản sao dữ liệu** để lưu một tệp JSON. Tệp có thông tin khách hàng nên hãy giữ ở nơi riêng tư.

```sh
npm run db:restore -- ban-sao.json --dry-run   # chỉ kiểm tra tệp
npm run db:restore -- ban-sao.json             # nhập vào database trống
```

Lệnh nhập đọc `DATABASE_URL` và từ chối ghi nếu database đã có dữ liệu.
