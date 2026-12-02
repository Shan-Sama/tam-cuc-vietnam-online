// Điểm vào bundle engine cho trình duyệt: frontend/engine.js
import { TamCucRoom } from '../backend/src/room';
(globalThis as unknown as { TamCucEngine: unknown }).TamCucEngine = { TamCucRoom };
