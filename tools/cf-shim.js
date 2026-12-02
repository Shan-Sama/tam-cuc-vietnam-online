// Giả lập 'cloudflare:workers' để chạy engine Durable Object ngay trong trình duyệt (chế độ chơi với Bot)
export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }
if (typeof globalThis.WebSocketRequestResponsePair === 'undefined') {
  globalThis.WebSocketRequestResponsePair = class { constructor(a, b) { this.request = a; this.response = b; } };
}
