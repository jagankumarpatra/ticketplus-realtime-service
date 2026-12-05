import "dotenv/config";
import { Redis } from "ioredis";
import { createRealtime } from "./realtime.js";

function required(name: string) { const value = process.env[name]; if (!value) throw new Error(`${name} is required`); return value; }
const subscriber = new Redis(required("REDIS_URL"));
subscriber.on("error", (error) => console.error("Redis subscriber error", error.message));
const { http } = await createRealtime({ jwtSecret: required("JWT_SECRET"), internalToken: required("INTERNAL_SERVICE_TOKEN"),
  bookingUrl: required("BOOKING_SERVICE_URL"), corsOrigins: required("CORS_ORIGINS").split(",").map((origin) => origin.trim()).filter(Boolean) }, subscriber);
http.listen(Number(process.env.PORT ?? 4002), () => console.info("realtime service listening"));
