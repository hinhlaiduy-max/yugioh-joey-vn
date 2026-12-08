# Yu-Gi-Oh! Power of Chaos: Joey the Passion — Bản Việt Hóa (iOS `.ipa` & PWA)

Phiên bản **Yu-Gi-Oh! Power of Chaos: Joey the Passion** Việt hóa thẻ bài dành cho iPhone (`.ipa` native qua Capacitor iOS & PWA), tích hợp toàn bộ **1.113 lá bài** từ bản *Legend Reborn* kèm hiệu ứng 3D phong cách *Duel Links*.

## Tính năng nổi bật
- **1.113 lá bài Offline 100%:** Bao gồm bộ Joey gốc, quái Dung hợp và **Tam Thần Ai Cập** (*Obelisk, Slifer, Ra*), dung lượng toàn bộ ảnh đã nén tối ưu chỉ ~16 MB.
- **Hiệu ứng 3D phong cách Duel Links:** GLSL Depth-Relief & Cutout Hologram từ chính tranh vẽ Anime gốc, Thẻ 3D Pop-Out Royal Foil xoay 360°, đòn chém `X-Slash` và nổ số sát thương `-LP`.
- **3 Đấu trường 3D (`🏟️`):** *Battle City KaibaCorp*, *Đền Thờ Ngàn Năm Ai Cập*, *Vương Quốc Bóng Tối*, kèm chế độ tiết kiệm pin tự ngắt GPU khi rời bàn đấu trên iPhone.
- **90 Cấp độ NPC Joey Wheeler:** Cứ thắng 1 trận mở khóa **1 lá bài mới**, cứ thắng 12 trận Joey tự động nâng cấp sức mạnh bộ bài (lên đến Cấp 90/90).

---

## Hướng dẫn đưa lên GitHub để tự động tạo file `.ipa` cài trên iPhone

Dự án đã cấu hình sẵn workflow [`.github/workflows/build-ios-ipa.yml`](./.github/workflows/build-ios-ipa.yml) chạy trên máy chủ `macos-latest` của GitHub để xuất ra file **`YuGiOh-Joey-VN.ipa`** (không cần máy Mac và không cần tài khoản Apple Developer trả phí \$99).

### Bước 1: Tạo kho chứa (Repository) trên GitHub
1. Đăng nhập vào **https://github.com** và bấm **New repository**.
2. Đặt tên tùy ý (ví dụ: `yugioh-joey-vn`), để chế độ **Public** (GitHub tặng miễn phí không giới hạn phút chạy máy chủ macOS cho repo Public!), không tích chọn *Add a README*, rồi bấm **Create repository**.
3. Copy đường dẫn HTTPS của repo (ví dụ: `https://github.com/<tên-bạn>/yugioh-joey-vn.git`).

### Bước 2: Đẩy mã nguồn lên GitHub
- **Cách nhanh nhất trên Windows:** Nhấp đúp chạy file **`push-github.bat`** trong thư mục này, dán đường dẫn repo GitHub vừa tạo vào rồi nhấn `Enter`.
- **Hoặc chạy bằng Terminal / PowerShell:**
  ```powershell
  cd C:\Users\PC\.gemini\antigravity\scratch\yugioh-joey-vn
  git init
  git branch -M main
  git add .
  git commit -m "Initial release Yu-Gi-Oh Joey VN iOS IPA"
  git remote add origin https://github.com/<tên-bạn>/yugioh-joey-vn.git
  git push -u origin main
  ```

### Bước 3: Tải file `YuGiOh-Joey-VN.ipa` & cài đặt vào iPhone
1. Mở trang repo GitHub của bạn $\rightarrow$ bấm vào tab **Actions** ở thanh trên cùng.
2. Bạn sẽ thấy tiến trình **Build iOS IPA (Joey the Passion VN)** tự động chạy (mất khoảng **3–4 phút**).
3. Ngay khi báo tích xanh ✅:
   - Mở mục **Releases** ở cột bên phải trang GitHub (bản **`latest-ipa`**) ngay trên trình duyệt **Safari của iPhone** để tải trực tiếp file **`YuGiOh-Joey-VN.ipa`** (không cần giải nén), *hoặc* tải gói `YuGiOh-Joey-VN-IPA` trong phần **Artifacts** của tab Actions trên máy tính.
4. Cài file `YuGiOh-Joey-VN.ipa` vào iPhone thông qua:
   - **SideStore / AltStore** (mở app SideStore trên iPhone $\rightarrow$ tab *My Apps* $\rightarrow$ dấu **`+`** $\rightarrow$ chọn file `YuGiOh-Joey-VN.ipa`).
   - Hoặc **Sideloadly / TrollStore / Feather / ESign**.
