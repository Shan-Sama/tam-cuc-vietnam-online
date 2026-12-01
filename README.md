# Tam Cúc Online (2–4 Người) — Cloudflare Pages + Workers Durable Objects

Dự án game bài **Tam Cúc** vận hành miễn phí ($0) trên hạ tầng **Cloudflare**, gồm 2 thư mục rõ ràng để bạn mở bằng **VS Code**, đẩy lên **GitHub** và liên kết deploy tự động:

```text
tam-cuc-online-cloudflare/
├── backend/                  # Cloudflare Workers + SQLite Durable Objects (Server chống gian lận)
│   ├── src/
│   │   ├── index.ts          # API tạo phòng (/api/rooms) & định tuyến WebSocket
│   │   ├── room.ts           # Durable Object quản lý từng chiếu bài (WebSocket Hibernation)
│   │   └── rules.ts          # Bộ luật Tam Cúc chuẩn (2/3/4 người, Kết <= Xe Hồng, Kết Lợn...)
│   ├── package.json
│   ├── tsconfig.json
│   └── wrangler.toml
├── frontend/                 # Web PC & Điện thoại (Deploy lên Cloudflare Pages)
│   ├── assets/
│   │   ├── logo.png          # Logo Tam Cúc
│   │   ├── cards/            # 14 file ảnh quân bài Đỏ (Đông Hồ) & Đen (Hàng Trống)
│   │   └── ket/              # 5 file ảnh chúc mừng Kết (Đôi, Ba, Tứ, Ngũ, Lợn)
│   ├── index.html            # Giao diện chiếu bài (nhẹ, gọi ảnh từ ./assets/)
│   ├── config.js             # Cấu hình URL Cloudflare Worker (1 dòng)
│   └── ws-client.js          # Module kết nối WebSocket & tự kết nối lại
└── README.md
```

---

## Bước 1: Mở bằng VS Code & Đẩy lên GitHub

1. Giải nén file `tam-cuc-online-cloudflare.zip` và mở thư mục gốc bằng **VS Code**.
2. Tạo một Repository mới trên GitHub (ví dụ `tam-cuc-online`).
3. Mở Terminal trong VS Code (`Ctrl + ~`) và chạy:

```bash
git init
git add .
git commit -m "Khoi tao du an Tam Cuc Online"
git branch -M main
git remote add origin https://github.com/<TEN_GITHUB_CUA_BAN>/tam-cuc-online.git
git push -u origin main
```

---

## Bước 2: Deploy Backend lên Cloudflare Workers (Miễn phí)

Cài Node.js (v20+) nếu máy chưa có, sau đó chạy trong Terminal VS Code:

```bash
cd backend
npm install
npx wrangler login
npx wrangler deploy
```

Sau khi deploy xong, terminal sẽ in ra đường dẫn Worker của bạn, ví dụ:
`https://tam-cuc-worker.<ten-subdomain>.workers.dev`

*(Kiểm tra nhanh bằng cách mở `https://tam-cuc-worker.<ten-subdomain>.workers.dev/api/health` trên trình duyệt — thấy `{"status":"ok"}` là thành công!)*

---

## Bước 3: Gắn URL Worker & Deploy Frontend lên Cloudflare Pages

1. Mở file `frontend/config.js` trong VS Code và dán URL Worker vừa nhận được:
   ```js
   window.TAM_CUC_CONFIG = {
     WORKER_URL: 'https://tam-cuc-worker.<ten-subdomain>.workers.dev'
   };
   ```
2. Lưu file và push lên GitHub:
   ```bash
   git add frontend/config.js
   git commit -m "Cau hinh Worker URL"
   git push
   ```
3. Vào **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - Chọn repo `tam-cuc-online`.
   - **Root directory / Build output directory:** `frontend` (để trống Build command).
   - Bấm **Save and Deploy**.

Xong! Bạn sẽ có ngay link chơi miễn phí có sẵn HTTPS (ví dụ `https://tam-cuc-online.pages.dev`) cho cả PC và điện thoại, và mỗi lần bạn sửa code rồi `git push` từ VS Code thì web sẽ tự cập nhật.
