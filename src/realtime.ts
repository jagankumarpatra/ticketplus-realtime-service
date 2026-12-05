import express from "express";
import { createServer } from "node:http";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { z } from "zod";
import { objectIdSchema, socketEventSchemas } from "@ticketplus/contracts";

type Subscriber = { subscribe: (channel: string) => Promise<unknown>; on: (event: "message", callback: (channel: string, message: string) => void) => unknown };
export type RealtimeConfig = { jwtSecret: string; internalToken: string; bookingUrl: string; corsOrigins: string[] };
const id = objectIdSchema;
const code = z.string().regex(/^SPLIT-[A-Z0-9]{4,}$/);
const messageSchema = z.discriminatedUnion("event", [
  socketEventSchemas["seats:updated"].omit({ serverNow: true }).extend({ event: z.literal("seats:updated") }),
  socketEventSchemas["event:surge"].omit({ serverNow: true }).extend({ event: z.literal("event:surge") }),
  socketEventSchemas["split:updated"].omit({ serverNow: true }).extend({ event: z.literal("split:updated"), roomCode: code }),
  socketEventSchemas["split:completed"].omit({ serverNow: true }).extend({ event: z.literal("split:completed"), roomCode: code }),
  socketEventSchemas["split:expired"].omit({ serverNow: true }).extend({ event: z.literal("split:expired"), roomCode: code }),
]);

export async function createRealtime(config: RealtimeConfig, subscriber: Subscriber, request: typeof fetch = fetch) {
  const app = express();
  app.get("/health", (_req, res) => res.json({ ok: true, serverNow: new Date().toISOString() }));
  const http = createServer(app);
  const io = new Server(http, { cors: { origin: config.corsOrigins }, allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    callback(null, !origin || config.corsOrigins.includes(origin));
  } });
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (typeof token !== "string") throw new Error("Missing token");
      const payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
      if (typeof payload === "string" || !id.safeParse(payload.sub).success) throw new Error("Invalid subject");
      socket.data.userId = payload.sub;
      next();
    } catch { next(new Error("Unauthorized")); }
  });
  io.on("connection", (socket) => {
    socket.emit("resync:required", { serverNow: new Date().toISOString() });
    const join = async (kind: "event" | "split", value: unknown, ack?: (result: object) => void) => {
      const parsed = (kind === "event" ? id : code).safeParse(value);
      if (!parsed.success) { ack?.({ ok: false, error: "Invalid room" }); return; }
      try {
        const roomId = kind === "event" ? parsed.data.toLowerCase() : parsed.data;
        const url = new URL(`/internal/realtime/authorize?kind=${kind}&id=${encodeURIComponent(roomId)}&userId=${encodeURIComponent(socket.data.userId)}`, config.bookingUrl);
        const response = await request(url, { headers: { "x-internal-service-token": config.internalToken }, signal: AbortSignal.timeout(5000) });
        if (!response.ok) { ack?.({ ok: false, error: "Room unavailable" }); return; }
        await socket.join(`${kind}:${roomId}`);
        ack?.({ ok: true, serverNow: new Date().toISOString() });
      } catch { ack?.({ ok: false, error: "Room authorization unavailable" }); }
    };
    socket.on("join:event", (value, ack) => { void join("event", value?.eventId, typeof ack === "function" ? ack : undefined); });
    socket.on("join:split", (value, ack) => { void join("split", value?.roomCode, typeof ack === "function" ? ack : undefined); });
  });
  subscriber.on("message", (channel, raw) => {
    if (channel !== "ticketplus:events") return;
    try {
      const parsed = messageSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) return;
      const data = parsed.data;
      const room = "eventId" in data ? `event:${data.eventId}` : `split:${data.roomCode}`;
      io.to(room).emit(data.event, { ...data, serverNow: new Date().toISOString() });
    } catch { /* ignore malformed external messages */ }
  });
  await subscriber.subscribe("ticketplus:events");
  return { app, http, io };
}
