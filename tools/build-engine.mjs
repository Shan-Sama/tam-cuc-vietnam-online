// Đóng gói engine server (backend/src/room.ts + rules.ts) thành frontend/engine.js
// để chế độ chơi với Bot dùng ĐÚNG luật của server. Chạy lại mỗi khi sửa room.ts / rules.ts:
//   npx esbuild@0.24 --version  (lần đầu sẽ tự tải)  →  node tools/build-engine.mjs
import { build } from 'esbuild';
// Cần esbuild: npm i -D esbuild (hoặc NODE_PATH tới nơi đã cài)
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
await build({
  entryPoints: [path.join(root, 'tools/engine-entry.ts')],
  bundle: true, format: 'iife', target: 'es2019', minify: false, legalComments: 'none',
  outfile: path.join(root, 'frontend/engine.js'),
  alias: { 'cloudflare:workers': path.join(root, 'tools/cf-shim.js') },
  // bot-agent.js được trang web nạp riêng → không đóng gói 2 lần
  plugins: [{ name: 'skip-agent', setup(b) { b.onResolve({ filter: /bot-agent\.js$/ }, () => ({ path: 'agent', namespace: 'empty' })); b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: '' })); } }],
  banner: { js: '/* Tam Cúc engine (tự sinh từ backend/src bằng tools/build-engine.mjs — không sửa tay) */' },
  logLevel: 'info'
});
