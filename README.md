# TicketPlus Realtime Service

The package and CI workflow are development scaffolds. Their checks validate the scaffold; the service functionality is still to be implemented.

Socket.io transport only. It authenticates JWT handshakes, validates room membership via booking-service, bridges Redis Pub/Sub events, and provides server-clock synchronization. Pricing and anti-scalper writes remain in booking-service.

## Environment

`REDIS_URL`, `JWT_SECRET`, `BOOKING_SERVICE_URL`, `INTERNAL_SERVICE_TOKEN`, `CORS_ORIGINS`, `PORT`
