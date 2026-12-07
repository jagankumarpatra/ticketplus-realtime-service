# TicketPlus Realtime Service

**[Open the live TicketPlus app ↗](https://ticketplus-serverless-ops-fh7d.vercel.app/)**

### Seat changes should travel as fast as the audience

An authenticated Socket.IO layer distributes booking events to authorized rooms and helps clients resynchronize after connection or reconnection.

```mermaid
sequenceDiagram
    participant B as Booking service
    participant R as Redis Pub/Sub
    participant S as Realtime service
    participant W as Web client
    W->>S: Connect with JWT
    S->>B: Authorize room access
    B-->>S: Membership decision
    B->>R: Publish state change
    R-->>S: Deliver event
    S-->>W: Forward validated update
    S-->>W: Request state resynchronization on connection
```

| Concern | Owner |
| --- | --- |
| Socket identity | JWT handshake verification |
| Room access | Booking-service authorization |
| Fan-out | Redis Pub/Sub → authorized Socket.IO rooms |
| Authoritative booking and pricing | Booking service, not the socket layer |
| Time | Server-clock synchronization support |

## Run and configure

Set `REDIS_URL`, `JWT_SECRET`, `BOOKING_SERVICE_URL`, `INTERNAL_SERVICE_TOKEN`, `CORS_ORIGINS` and `PORT`; see `.env.example`. The realtime and booking services need compatible JWT/internal configuration and a shared Redis connection.

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Use Node 22 and the pinned pnpm version. Automated socket and reconnect checks do not replace a hosted integration test with the other services.

---
[TicketPlus architecture & repositories](https://github.com/jagankumarpatra/TicketPlus) · [Master specification (PDF)](https://github.com/jagankumarpatra/TicketPlus/blob/main/docs/TicketPlus_Project1_Master_Specification_v4.pdf) · [Deployment guide](https://github.com/jagankumarpatra/ticketplus-web/blob/main/docs/deployment.md)
