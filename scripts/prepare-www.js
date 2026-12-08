// Đóng gói toàn bộ tài nguyên game + 1.113 lá bài offline vào thư mục www/ cho Capacitor iOS (.ipa)
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');

const FILES = ['index.html', 'manifest.json', 'sw.js'];
const DIRS = ['css', 'js', 'icons', 'assets'];

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    if (path.basename(src) === 'cards-pack.zip') return; // Không chép file zip nguồn vào trong .ipa
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

if (fs.existsSync(WWW)) {
  fs.rmSync(WWW, { recursive: true, force: true });
}
fs.mkdirSync(WWW, { recursive: true });

for (const f of FILES) {
  const src = path.join(ROOT, f);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(WWW, f));
  }
}

for (const d of DIRS) {
  const src = path.join(ROOT, d);
  if (fs.existsSync(src)) {
    copyRecursive(src, path.join(WWW, d));
  }
}

const cardImgs = fs.existsSync(path.join(WWW, 'assets', 'cards'))
  ? fs.readdirSync(path.join(WWW, 'assets', 'cards')).length
  : 0;

console.log(`[prepare-www] Đã đóng gói thành công vào www/ (${cardImgs} ảnh thẻ bài offline).`);
