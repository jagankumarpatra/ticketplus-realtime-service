# TicketPlus Realtime Service

The service verifies JWT handshakes, checks room authorization with booking-service, forwards validated Redis Pub/Sub messages, and prompts clients to resynchronize after connection.

Socket.io transport only. It authenticates JWT handshakes, validates room membership via booking-service, bridges Redis Pub/Sub events, and provides server-clock synchronization. Pricing and anti-scalper writes remain in booking-service.

## Environment

`REDIS_URL`, `JWT_SECRET`, `BOOKING_SERVICE_URL`, `INTERNAL_SERVICE_TOKEN`, `CORS_ORIGINS`, `PORT`
