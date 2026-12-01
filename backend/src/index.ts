export { TamCucRoom } from './room';

interface Env {
  TAM_CUC_ROOM: DurableObjectNamespace;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function generateRoomCode(): string {
  return 'TC-' + Math.floor(1000 + Math.random() * 9000);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({ status: 'ok', service: 'tam-cuc-worker' }, { headers: CORS_HEADERS });
    }

    // Tạo phòng mới: POST /api/rooms
    if (request.method === 'POST' && url.pathname === '/api/rooms') {
      const body = await request.json().catch(() => ({})) as Record<string, unknown>;
      const roomCode = generateRoomCode();
      const id = env.TAM_CUC_ROOM.idFromName(roomCode);
      const stub = env.TAM_CUC_ROOM.get(id);
      const initRes = await stub.fetch(new Request('https://room.internal/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, roomCode })
      }));
      const data = await initRes.json();
      return Response.json(data, { headers: CORS_HEADERS });
    }

    // Kiểm tra thông tin phòng hoặc kết nối WebSocket: /api/rooms/TC-1234(/ws)
    const match = url.pathname.match(/^\/api\/rooms\/(TC-\d{4})(\/ws)?$/i);
    if (match) {
      const roomCode = match[1].toUpperCase();
      const id = env.TAM_CUC_ROOM.idFromName(roomCode);
      const stub = env.TAM_CUC_ROOM.get(id);
      const res = await stub.fetch(request);
      if (res.status === 101) return res; // WebSocket upgrade
      const headers = new Headers(res.headers);
      Object.entries(CORS_HEADERS).forEach(([k, v]) => headers.set(k, v));
      return new Response(res.body, { status: res.status, headers });
    }

    return new Response('Tam Cuc Workers API. Use /api/health or /api/rooms.', { status: 404, headers: CORS_HEADERS });
  }
};
