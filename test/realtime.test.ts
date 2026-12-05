import jwt from "jsonwebtoken";
import { io as client, type Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRealtime } from "../src/realtime.js";

const secret = "realtime-test-secret-32-characters-long", eventId = "0123456789abcdef01234567", userId = "0123456789abcdef01234568";
let server: Awaited<ReturnType<typeof createRealtime>>, url: string, listener: (channel: string, message: string) => void;
const sockets: Socket[] = [];
function onceSocket(socket: Socket, event: string): Promise<unknown> { return new Promise((resolve) => socket.once(event, resolve)); }
describe("realtime", () => {
  beforeAll(async () => {
    const subscriber = { subscribe: async () => 1, on: (_event: "message", callback: typeof listener) => { listener = callback; } };
    const request = (async (input: string | URL | Request) => new Response(null, { status: String(input).includes(eventId) ? 200 : 404 })) as typeof fetch;
    server = await createRealtime({ jwtSecret: secret, internalToken: "token", bookingUrl: "http://booking.test", corsOrigins: [] }, subscriber, request);
    await new Promise<void>((resolve) => server.http.listen(0, "127.0.0.1", resolve));
    const address = server.http.address(); if (!address || typeof address === "string") throw new Error("No address");
    url = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => { sockets.forEach((socket) => socket.disconnect()); await new Promise<void>((resolve) => server.io.close(() => resolve())); });
  it("rejects unauthenticated sockets", async () => {
    const socket = client(url, { auth: { token: "bad" }, reconnection: false }); sockets.push(socket);
    const error = await onceSocket(socket, "connect_error") as Error; expect(error.message).toBe("Unauthorized");
  });
  it("authorizes room joins, relays valid messages, and requests resync on reconnect", async () => {
    const token = jwt.sign({}, secret, { subject: userId, algorithm: "HS256" });
    const socket = client(url, { auth: { token }, autoConnect: false, reconnection: false }); sockets.push(socket);
    const resync = onceSocket(socket, "resync:required"); socket.connect();
    expect(await resync).toHaveProperty("serverNow");
    expect(await socket.timeout(3000).emitWithAck("join:event", { eventId })).toMatchObject({ ok: true });
    expect(await socket.timeout(3000).emitWithAck("join:event", { eventId: userId })).toMatchObject({ ok: false });
    const broadcast = onceSocket(socket, "seats:updated");
    listener("ticketplus:events", JSON.stringify({ event: "seats:updated", eventId, seatIds: [userId] }));
    expect(await broadcast).toMatchObject({ eventId, seatIds: [userId] });
    socket.disconnect();
    const nextResync = onceSocket(socket, "resync:required"); socket.connect();
    expect(await nextResync).toHaveProperty("serverNow");
  });
});
