# Distributed Multi-Channel Notification Gateway

## Premliminary

Exploratory and educational take on highly scalable, multi-channel backend notification microservice built with **NestJS**. It is designed to abstract the complexity of third-party delivery providers (SendGrid, Twilio, Firebase) and provide a unified, secure, and asynchronous API for internal services to trigger communications.

Instead of processing network requests synchronously, this gateway ingests requests, securely validates them, guarantees idempotency, and offloads processing to **Redis/BullMQ** background workers to ensure zero dropped messages and high availability.

## Architectural Goals

When designing this system, I prioritized reliability and security over simple CRUD patterns:

- **Decoupling & Asynchrony:** API requests must resolve in milliseconds. All third-party network calls are offloaded to isolated background queue consumers.
- **Fault Tolerance:** If a third-party provider goes down, the message should not be lost. It must fail safely and be retry-able.
- **Idempotent Execution:** Network blips shouldn't result in a user getting spammed with 5 identical emails. The system must recognize and safely intercept duplicate requests.
- **Cryptographic Security:** Both inbound requests and third-party webhooks must be strictly validated using cryptographic signatures and timing-safe comparisons.

## Key Features

- **Multi-Channel Delivery:** Unified pipeline routing for Email (SendGrid), SMS (Twilio), and Push Notifications (Firebase).
- **Idempotency Engine:** A custom NestJS Interceptor backed by Redis that caches request signatures to automatically intercept duplicate network requests.
- **Sliding-Window Rate Limiting:** A custom NestJS Guard utilizing Redis Sorted Sets (`ZADD`, `ZREMRANGEBYSCORE`) to prevent API abuse with millisecond precision.
- **Finite State Machine (FSM):** Strict mathematical validation for notification lifecycles (`QUEUED` ➔ `SENT` ➔ `DELIVERED`), preventing illegal state regressions.
- **Dynamic Template Engine:** Built-in Handlebars compiler to securely inject user variables into notification payloads before dispatch.
- **Secure Webhook Ingestion:** Custom security guards that parse incoming payloads and validate cryptographic signatures from external providers (e.g., `x-twilio-signature`).
- **Rigorously Tested:** Comprehensive Testing Pyramid including mocked Unit tests, Redis integration tests, and Supertest End-to-End (E2E) suites.

## Tech Stack

| Technology                  | Role in Project                                   |
| :-------------------------- | :------------------------------------------------ |
| NestJs (Node.js/Express)    | Framework                                         |
| Typescript                  | Language                                          |
| PostgreSQL (via Prisma ORM) | Database                                          |
| Redis & BullMQ              | Message Broker/Cache                              |
| Jest & Supertest            | Testing                                           |
| Docker & Docker Compose     | local PostgreSQL, Redis, 3rd Party mock container |

## System Architecture & API Endpoints

### The Data Flow

1.  **Ingestion:** Client hits `/v1/notifications` with an API key, Idempotency key, and payload.
2.  **Validation:** DTOs, API Key Guards, and Rate Limiters validate the request.
3.  **Persistence:** The request is saved to PostgreSQL in a `QUEUED` state.
4.  **Broker:** The job is pushed to the BullMQ Redis Queue.
5.  **Consumption:** The specific worker (Email, SMS, or Push) picks up the job, compiles the Handlebars template, and dispatches it via the SDK.
6.  **Webhooks:** Providers send delivery receipts back to `/v1/webhooks/*` which updates the database via the Finite State Machine.

| Method | Endpoint                | Description                                                          |
| :----- | :---------------------- | :------------------------------------------------------------------- |
| `POST` | `/v1/notifications`     | Ingests a new notification. Requires `x-app-key` and `x-app-secret`. |
| `POST` | `/v1/webhooks/twilio`   | Twilio delivery receipt webhook. Requires cryptographic signature.   |
| `POST` | `/v1/webhooks/sendgrid` | SendGrid delivery receipt webhook.                                   |
| `POST` | `/v1/webhooks/push`     | Mobile app push receipt webhook.                                     |

## Local Setup & Installation

**Prequisites**: You must have Node.js (v18+) and Docker installed on your machine.

### 1. Clone and Install

```bash
git clone git@github.com:felineeee/notif-backend.git
cd notif-backend
npm install
```

### 2. Environment Configuration

Configure the `docker-compose.yml` as you like, notable mention was the `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB`. You might also want to configure the volumes.

Configure the `.env` file in the root directory, match and paste the connection string to the template as such:

```
PORT=3000
DATABASE_URL="postgresql://c_log:supersecretpassword@localhost:5432/notification_db_dev"

APP_KEY = some_key_123
APP_SECRET = super_secret_password_abc

REDIS_HOST="localhost"
REDIS_PORT=6379

TWILIO_ACCOUNT_SID="ACXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
TWILIO_AUTH_TOKEN="your_test_token"
TWILIO_PHONE_NUMBER="+15017122661"

FIREBASE_PROJECT_ID="mock-project"
FIREBASE_CLIENT_EMAIL="mock@mock.com"
FIREBASE_PRIVATE_KEY_B64=LS0tLS1CRUdJTiBQUklWQVRFIEtFWS0tLS0tCk1JSUV2Z0lCQURBTkJna3Foa2lHOXcwQkFRRUZBQVNDQktnd2dnU2tBZ0VBQW9JQkFRQ3V5MWZqK09RUUFZSUsKUGVBTlZDMENoSHoxWVFnWjNkRGNVUGJna0c4bFpqL0ZXUXV4RTF3Vjg5TDV6WG04T2IwOEdVdmQ5UFU3WDU2VwozSFY3MkRtbEsrVHhuWTBKUzd2SFA1aXhFOWczbTRDM1ROTlZ4dk40eUJQQW1wKys3aHRRS1ExdDJ4bEFEaGIvCkp3M1VxMnhPT2FKYTlYT0JTM3VuVzlIaXIzRHBwTDgrd09peWVnRHdjTm5ZaXhmVGUvdEx3Y2N3TXR0ak9sdFkKTE1LVmdQNTNRbzVhSTJUc0dVcWI3dEdlVWp5dW15bWdJbGJxamdTZ3BpTjQvZHNjYkVjTGZiKzZ3MmJmYU9oVgoyVE4xN2tMckNNMWdiRzIzZ1kzaS9oOEJqQURkQ3pWNUNTMmZlNGVWS2N3WmdzbHVncE9QTmRzOFRZSVF5ZndrCmFObkJybHIzQWdNQkFBRUNnZ0VBSUczcmxZazB6dDlvdi91dzJPZzRIWkoxR0pWekNsR0VFWXdYOFp2NmN3YmcKWi8zWVZIY1NDNlNjRE9xWlhsbWNDVTFzTFBib2xLWnQ1dkZwL3Bza1BzZkJCeTdDM3VtbEloZGpmZDcvcTNsMwpUUXE4M3RvMWk4QWJJZzNOKzM5em85Q3FCQ3ExS1pRem9nMGQzTW9kSXZwQWEvM0QrMFlFNEEwQ0NMdWlDRWJRClk4MU05QjhCMWtGY21PMnBabHE2VkhyREw0dnQ0UFpNWXUzTkJTVTQwWFVNUXZkQk9tVkR2eElaNW1SM3NGbVAKSjZHdUw5NU5yOThsbysrbFRMbkdqdmNjUm1lUk1YalA5cFlLSC8wb0VjSS9icStlc0xxdW5xS0o5UUx1MXJGdApReFpqckU5dm1yM0xHaU9wOE4wQ215ZEJXUDVoT2NVelRSUjFUMU5JS1FLQmdRRHhVS2NubjQ2Mml4VWZNYTd1CkNLdUZBMXZib0REWk5XNThOTllFem1UWDdrWG1KdU1CTEcwbEN1bm9IU2gxZk9IWlVRZmRPdXdmNUphaWhGWDEKUTBGUmpyVUx3aTExYnZOWUtINStNTHBiSzh2S05YYnlEd25MSERJZ29VS3RxcmtZeUs2OFd5N2pVS2hHa1JvLwpURVkzeVR2S01vRjRVVDhrU1BOb05MME9qUUtCZ1FDNWJtUXZ2M0I3UEl6LzJmUVlXK0JOTTQxbmRnRFhjTm5OClltbnNSRllTWkpEU2o3QzdUTlRpU20xWHBveEtMV0duWFdHNkpKbWc1TTNqTnZNMFQyTHZ2cnUxR04ySlV4djkKSUFiZ0xiTTlwbzVSL3lvc2wzS3pVT09hckJBNmpMNWY0akpCTkx6bnc1K3lJSjJDdTRpYmhjT1JPNmpVbi9rUApzQUh6d1ZzQWt3S0JnR1Zhb0xwdHM3MUw4VlVtd3ZoTFArOGdHQWJJNDN0M2k2NHphdWlkMzVFcURNVzc4NEJjCnJvTHVjSXdESXlrbGlKNkVBQytWUGZPdlNPMTljN1VOeUhOKzR0L0xjTmh2LzFrNXVOYzdsQ29TM1FkVEtXQkYKbkxGb2FFMTRMYzlQYzJyTGIwakJhNUlpSUd0ektua0hpajZJRU1xK0o4N25JUVFXZDlWK3dTRkpBb0dCQUo4RQpETVJwamtNUWZQWFhhWjBPQlA4UGEzN0MwaHZ1dWNpSVViOThKcmVsS0JCNWlweEVXZmNvempXeExITmNFWGRkCi9EV050M1VqWVhBdEtraThuMkpyRlR0SzlJZ1VEbGQyaEk3d2dkb25uN3F2Yi9KSGVlUk9STERhUnh4K242OUkKSWNLTFFFZ2NHVEcvQ0hRWThDQTJpS3hlRmYwb3BvUU9jczRmRFRRakFvR0JBS2V6dXJtOVlSME9rb2hJTlNvNApybXV6SXl2K1hJYUUrRE0reUFINTNETXc1UlBEOWlLbDVEN1NrRGVWTUJDR2wxUzN4UThrUnVJMjhKdUVES2kzCjhhNmtUaktCMUkyamNhZHhBcEVRUjBpQmNYVG9KdGJBSHFxczV1NEpYMEtJSENUR3JsQlpmNmlkNkZnVnZ4K0MKQ1Fpd2h6amlTc1FZYUpPdWNEZUVYdDVLCi0tLS0tRU5EIFBSSVZBVEUgS0VZLS0tLS0K

SENDGRID_API_KEY="SG.mock_development_key_123"

TWILIO_ACCOUNT_SID="ACXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
TWILIO_AUTH_TOKEN="your_test_token"
TWILIO_PHONE_NUMBER="your_test_token"
```

or you can simply just copy the `.env.example` to the `.env`

```
# On root directory
cp .env.example .env
```

### 3. Boot the Database and Sync Schema

```
# Start the PostgreSQL containers
docker compose up -d

# Push the schema to the database
npx prisma generate dev --name init
```

### 4. Start the Application

```
npm run start:dev
```

### 5. Unit and Integration Tests

```
# Run all standard specs
npm run test

# Run specific test layer
npm run test --rate-limiter
```

### 6. End-to-End (E2E) Test Suite

```
npm run test:e2e
```

## Roadmap and Planned Upgrades

- **Canonical Data Model (CDM) Refactor:** Abstracting provider-specific webhook payloads (Twilio, SendGrid) into a single, unified DTO format to clean up controller logic.
- **Dead Letter Queues (DLQ):** Implementing an automated retry and DLQ architecture for messages that fail delivery after 3 attempts.
- **Notification Preferences:** Adding a user-preference table to respect opt-outs and channel preferences dynamically at the routing level.
