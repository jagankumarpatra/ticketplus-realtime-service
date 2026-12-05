import { Redis } from "ioredis";
import jwt from "jsonwebtoken";
import { io as connect } from "socket.io-client";
import { describe, expect, it } from "vitest";
import { createRealtime } from "../src/realtime.js";

describe.skipIf(!process.env.TEST_REDIS_URL)("Redis to Socket.io bridge", () => {
  it("delivers a real published seat update to an authorized room", async () => {
    const subscriber = new Redis(process.env.TEST_REDIS_URL!, { lazyConnect: true });
    const publisher = new Redis(process.env.TEST_REDIS_URL!, { lazyConnect: true });
    await Promise.all([subscriber.connect(), publisher.connect()]);
    const secret = "real-redis-test-secret-32-characters", eventId = "0123456789abcdef01234567", userId = "0123456789abcdef01234568";
    const request = (async () => new Response(null, { status: 200 })) as typeof fetch;
    const service = await createRealtime({ jwtSecret: secret, internalToken: "token", bookingUrl: "http://booking.test", corsOrigins: [] }, subscriber, request);
    await new Promise<void>((resolve) => service.http.listen(0, "127.0.0.1", resolve));
    const address = service.http.address(); if (!address || typeof address === "string") throw new Error("No address");
    const socket = connect(`http://127.0.0.1:${address.port}`, { auth: { token: jwt.sign({}, secret, { subject: userId }) }, autoConnect: false });
    try {
      const connected = new Promise<void>((resolve) => socket.once("connect", resolve)); socket.connect(); await connected;
      expect(await socket.timeout(5000).emitWithAck("join:event", { eventId })).toMatchObject({ ok: true });
      const message = new Promise<unknown>((resolve) => socket.once("seats:updated", resolve));
      await publisher.publish("ticketplus:events", JSON.stringify({ event: "seats:updated", eventId, seatIds: [userId] }));
      expect(await message).toMatchObject({ eventId, seatIds: [userId] });
    } finally {
      socket.disconnect();
      await new Promise<void>((resolve) => service.io.close(() => resolve()));
      await Promise.all([subscriber.quit(), publisher.quit()]);
    }
  }, 30000);
});
