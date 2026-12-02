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
│   ├── ws-client.js          # WebSocket: ping 20s, tự nối lại 1.2s→6s, báo icon sóng
│   ├── bot-agent.js          # Trí tuệ Bot dùng chung (Bot trên máy + server đánh hộ) — chỉ thấy bài công khai
│   ├── engine.js             # Engine server đóng gói cho chế độ chơi với Bot (TỰ SINH — không sửa tay)
│   ├── local-room.js         # Bàn chơi với Bot chạy ngay trên trình duyệt bằng engine.js
│   └── sw.js                 # Service Worker: lưu sẵn ảnh/font trên máy người chơi
├── tools/                    # build-engine.mjs: sinh lại frontend/engine.js từ backend/src
└── README.md
```

## Cập nhật nhanh (đã có sẵn repo & Worker)

```bash
# Backend (Worker + Durable Objects) — chạy lại để server nhận luật mới
cd backend
npm install
npx wrangler deploy

# Frontend (Cloudflare Pages tự deploy khi push)
cd ..
git add .
git commit -m "Mo ta thay doi"
git push
```

Kiểm tra server: mở `<WORKER_URL>/api/health` → thấy `"version":"2.3.0"` là đã chạy bản mới.

## Nhật ký phiên bản

### v2.4.0
* **Nút KẾT duy nhất ở nước cuối:** cả tay là 1 bộ → nút đổi thành `KẾT`, bấm là hạ **ngửa luôn** và hô Kết (không úp rồi mới ngửa). Các nhà khác tự hạ úp phần bài còn lại, chỉ việc Ngửa đè hoặc Chui.
* **Trình làng chỉ ở nước đầu tiên.** Giữa ván nhà cầm Cái còn Tứ/Ngũ tử thì **GỌI** bình thường (úp 4/5 lá), nhà khác có bộ to hơn cũng úp xuống bắt.
* **Vẩy Ba:** Nhà Cái còn 4 lá = Bộ ba (Tướng-Sỹ-Tượng / Xe-Pháo-Mã) + 1 lẻ → `VẨY BA` (như Vẩy Đôi, các nhà chọn 3 lá để đè hoặc bỏ). Nút VẨY nằm bên phải, chỗ nút Trình làng.
* **Tên gọi:** Mã/Pháo/Xe hồng; Tượng = Tịnh (hồng/vàng/thâm/mù); Sỹ thâm/mù; Mã mù; bàn 3 người Sỹ ông / **Sỹ bà** (tranh Nữ Sỹ riêng). Bộ ba Ông / Bà / đỏ / đen. "Kết Lợn" không còn bị lặp chữ.
* **Luật Đền mới:** truy hồi từ nước gần Kết nhất (trong chuỗi các nước nhà Kết giữ Cái): ai cầm bộ đỏ to hơn mà không ra bắt thì bị đền, rồi mới xét người xả Hàng Đỏ sớm. Đơn Tượng đỏ không tính đền; đôi Tượng đỏ vẫn tính. Nhà bị đền trả `(n−1)×(Kết−Bình)`, mọi nhà vẫn tính được/thiếu riêng — tổng luôn = 0.
* **Gọi bài:** chỉ hô Một / Đôi / Hai / Ba (+ cây hoặc số), bỏ "Một đôi"; chữ gọi to, viền đậm, giữ ~2,3s. Đang cầm Cái tới lượt gọi → sau quạt bài phát sáng nhấp nháy.
* **Bot & đánh hộ:** chế độ Bot chạy đúng engine server ngay trên máy; mỗi Bot là 1 agent chỉ nhận đúng gói dữ liệu của người chơi đó (bài mình + bài đã ngửa/đã ăn). Server đánh hộ người hết giờ bằng cùng agent. Bài Cái úp chưa mở không còn lộ loại/độ mạnh cho nhà khác.
* **Xếp bài tự động** theo kinh nghiệm: bộ ba, đôi, tốt, lẻ (Xe-Pháo-Mã dính đôi Mã → giữ bộ ba, dính đôi Xe → giữ đôi Xe, đôi Pháo 50/50).
* **Danh tính:** chủ bàn giữ nguyên mã phiên khi tạo bàn; rời phòng khi chưa chơi ván nào → vào lại phải được duyệt; đang chơi dở thì vào lại ngồi luôn (giữ điểm). Rớt mạng chờ hết thời gian mặc định mới đánh hộ. Hồ sơ có nút tạo tài khoản mới.
* **Giao diện:** bỏ thông báo hệ thống khỏi ô chat nhỏ (chỉ tin người chơi, nằm bên phải, tự mờ); quân đã ăn không che/bị che bởi quạt; quân ăn nhà đối diện co sát lại; quạt giữ cỡ bài lúc chia; tên bộ trên đầu ô bài; avatar tên 2 dòng + mã; bảng tổng kết cố định cột tên, kéo ngang; chống copy chữ/ảnh quân bài (trừ chat & mã bàn).
* Khi sửa `backend/src/room.ts` hoặc `rules.ts` sau này: chạy `npm i --no-save esbuild && node tools/build-engine.mjs` để sinh lại `frontend/engine.js` cho chế độ Bot.

**v2.3.0**
- Mọi thao tác đều có thời gian mặc định, hết giờ máy tự quyết (Online do server, chơi với Bot do máy mình): Nhà Cái gọi bài 30s • Úp bài 20s • Ngửa/Chui 15s tính từ lúc Cái mở quân • Bỏ bài khi Trình làng 20s • Đè/Bỏ đôi khi Vẩy 20s.
- Thanh thời gian chạy ở mép trên bàn (xanh → vàng → đỏ) kèm nhãn thao tác + số giây, cả làng cùng thấy; hết ván cũng có thanh đếm 60s tự chia.
- Bài trên tay: mỗi lá chỉ được che tối đa 1/5 lá bên dưới (cả xòe quạt và dàn hàng ngang); không đủ chỗ thì tự thu nhỏ bài.

**v2.2.0 (chỉ frontend)**
- Chọn bài lúc nào cũng được (kể cả khi Cái đang gọi); nút đánh chỉ sáng khi tới lượt.
- Kéo-thả tự xếp bài: kéo qua khe nào khe đó mở ra, thả là lá bài nhảy vào; thứ tự lưu trên máy người chơi. Nút "↺ XẾP TỰ ĐỘNG" xếp lại theo độ mạnh.
- Điện thoại dọc xòe 1 hàng (nghiêng nhiều hơn, đẩy quạt lên cao); quạt bài luôn nằm trên cùng.
- Ô chat thu nhỏ luôn hiện 2–3 tin mới nhất trên điện thoại/iPad; bong bóng thoại bật lên ở avatar người đang chơi vừa nhắn.
- Nút xem lại bảng tổng kết thu gọn thành icon 📊 trên thanh top.

**v2.1.0**
- Công thức điểm zero-sum chuẩn: Truyền thống mỗi nhà thua trả (k − quân ăn), nhà thắng nhận (n−1)k + a − T. Đè Tốt Đỏ / Đền Hàng Đỏ: nhà bị phạt trả thay cả bàn phần Kết (n−1)(k − Bình), các nhà khác chỉ tính được/thiếu so với Bình.
- Bảng điểm Kết mặc định mới, Truyền thống tách theo Tay 2 / Tay 3 / Tay 4, Hiện đại 1 cột thưởng/nhà (kể cả Ăn toàn Đen/Đỏ, Kết Lợn).
- Chủ bàn chỉnh **Cài đặt bàn** ngay trong phòng giữa các ván: chế độ điểm, số ván, luật, điểm Kết, khóa bàn, mật khẩu.
- Một nút CHIA BÀI duy nhất giữa bàn; tổng kết tự đóng sau 10s, đếm lùi 60s rồi server tự chia (tránh treo bàn).
- Quạt bài: mép trên mỗi quân lộ đủ tên + chữ Hán, tự co cỡ bài vừa màn hình; điện thoại dọc nhiều bài xòe 2 hàng. Không xòe lại khi người khác thao tác.
- Trình làng phải tự chọn đúng 4/5 Tốt; có Ngũ tử mà chỉ trình Tứ tử thì được cảnh báo (không cướp cái); được trình nhiều bộ ở các lượt khác nhau.
- Luôn được Ngửa bài (bộ không hợp lệ thì ngửa cho vui, không tính ăn). Thoại: chỉ hô "… đây / … ăn rồi / Đè …" khi to hơn thật; Chui: "Chui / Trẩm / Đi / Cho ăn / Bỏ".
- Người được duyệt giữa ván xem bàn và chờ ván sau (chip mờ ở góc bàn); Chủ bàn kick người treo khi hết ván; tên hiển thị kèm mã `#xxxx` cố định theo trình duyệt.
- Chat nổi mở từ nút 💬 trên điện thoại/iPad (không che ghế hay bài); ném/tặng đồ không ghi vào chat; bỏ số quân ăn ở avatar của mình.

**v2.0.0**
- Mức Bình cố định theo số người: Tay 2 = 8 lá, Tay 3 = 3 lá, Tay 4 = 2 lá (`Điểm ván thường = Quân ăn − Bình`, tổng bàn = 0).
- Bàn 3 người bỏ đúng 5 lá: Tướng Đỏ, Tướng Đen, 1 Sỹ Đỏ, 1 Sỹ Đen, 1 Tốt Đen (còn 27 lá, mỗi nhà 9). Tứ tử Đen = đủ bộ → Trình làng & Cướp cái; Tứ tử Đỏ không cướp cái.
- Trình làng chỉ ở nước đầu tiên; về sau chỉ khi đang cầm Cái mà vẫn còn Tứ/Ngũ tử.
- Luật mới **Ăn trắng đặc biệt** (bàn 3–4 người): bài chia ra toàn Đỏ/toàn Đen, cầm Cái ở lượt 1–4 → hạ ăn tất, truy hồi cả quân đã đánh để trình làng. Toàn Đen: 3 người 6 lá/nhà, 4 người 4 lá/nhà; Toàn Đỏ: 3 người 4 lá/nhà, 4 người 3 lá/nhà (chỉnh được trong Cấu hình Admin).
- Server Online viết lại đầy đủ luật (trình làng, vẩy đôi, hạ quân, ép kết, đền, 2 chế độ điểm) với luồng úp đồng thời → 2s mở bài Cái → ngửa/chui đồng thời → giữ 3s → thu quân. Người mất mạng/treo máy được đánh hộ để bàn không bị kẹt.
- Ném/tặng đồ bay đúng từ người ném tới người nhận theo góc nhìn từng máy; hiệu ứng vỡ trứng/cà chua + âm thanh mới.
- Bài chỉ xòe 1 lần khi chia; chọn bài không dựng lại quạt.
- Toàn màn hình, không thanh trượt, tự co giãn cho PC ngang, điện thoại dọc & xoay ngang.
- Tải trước toàn bộ ảnh + Service Worker cache; tự vào lại bàn khi tải lại trang (`?room=TC-xxxx`).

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
