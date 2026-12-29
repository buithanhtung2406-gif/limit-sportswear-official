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
- `db/`, `netlify/database/migrations/`: kết nối và cấu trúc PostgreSQL trên Netlify
- `drizzle/`, `worker/`, `build/`, `vite.config.ts`, `wrangler.jsonc`: bản chạy bằng Cloudflare D1, cũng là bản chạy thử trên máy
- `tests/`: kiểm tra tự động

## Chạy trên máy

Cần Node.js 22.13 trở lên. Các lệnh dưới đây chạy trong Bash (Linux, macOS hoặc Git Bash).

```sh
npm ci
ADMIN_PASSWORD=mat-khau-thu ADMIN_SESSION_TOKEN=chuoi-ngau-nhien-dai npm run dev
```

Nếu báo lỗi `Cannot apply new_sqlite_classes migration`, tạm đổi tên `wrangler.jsonc` khi chạy thử rồi đổi lại, vì file này trùng cấu hình với `vite.config.ts`.

Bản trên máy dùng dữ liệu riêng, không đụng tới dữ liệu của web thật.

## Kiểm tra trước khi đưa lên `main`

```sh
npx tsc --noEmit
npm test
NETLIFY=1 npm run build:netlify
```

`npm test` tự build trước rồi mới chạy kiểm tra.

## Cấu hình trên Netlify

Đặt `ADMIN_PASSWORD`, `ADMIN_SESSION_TOKEN` và `DATABASE_URL` (hoặc `NETLIFY_DB_URL`) trong phần Environment variables. Không ghi các giá trị này vào Git. Cách chuyển dữ liệu từ bản cũ nằm trong [NETLIFY-MIGRATION.md](NETLIFY-MIGRATION.md).
