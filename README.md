# blinkr

Distributed URL shortener at scale — **10K writes/sec** and **100K reads/sec** with consistent hashing, multi-layer caching, click analytics, and geo-routing. The classic system design, production-grade.

## Architecture

![System Architecture](docs/images/architecture.png)

### Cache Lookup Strategy

![Cache Lookup Strategy](docs/images/cache-strategy.png)

### Redirect Flow (Hot Path)

![Redirect Flow](docs/images/redirect-flow.png)

## Tech Stack

- **Runtime:** Node.js 20 + TypeScript 5.6 + NestJS 10
- **Database:** DynamoDB (PAY_PER_REQUEST, TTL, GSIs)
- **Cache:** In-memory LRU (L1) + Redis/ElastiCache (L2)
- **Queue:** SQS + DLQ for async analytics
- **CDN:** CloudFront for edge caching + geo-routing
- **Compute:** ECS Fargate (API + Worker services)
- **IaC:** AWS CDK v2 (TypeScript, 7 stacks)
- **Observability:** OpenTelemetry tracing, Pino logging, CloudWatch EMF metrics
- **Testing:** Jest, aws-sdk-client-mock, @nestjs/testing, supertest

## Key Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| ID generation | DynamoDB atomic counter → Base62 (BigInt) | Collision-free, 62⁷ = 3.5T codes |
| Redirect status | 302 (not 301) | URL updates + accurate click counting |
| Cache layers | L1 in-memory + L2 Redis | L1 eliminates 80% of Redis calls |
| Consistent hashing | Application-level hash ring | Graceful degradation on node failure |
| Analytics | Fire-and-forget SQS | Never blocks redirect response |

## API

```bash
# Create short URL
POST /api/v1/urls
{ "originalUrl": "https://example.com", "customCode": "mylink", "expiresAt": "2027-01-01" }

# Redirect
GET /:code → 302 redirect

# Get URL metadata
GET /api/v1/urls/:code

# Get click analytics
GET /api/v1/urls/:code/analytics?from=2026-01-01&to=2026-12-31

# Deactivate
DELETE /api/v1/urls/:code

# Health check
GET /health
```

### Create Short URL

![Create URL Flow](docs/images/create-url-flow.png)

### Analytics Processing

![Analytics Processing](docs/images/analytics-processing.png)

## Data Model

![Data Model](docs/images/data-model.png)

### URL Lifecycle

![URL Lifecycle](docs/images/url-lifecycle.png)

### ID Generation

![ID Generation](docs/images/id-generation.png)

## Infrastructure

7 CDK stacks: Network → Storage + Cache + Queue → Compute → CDN → Observability

![Infrastructure Stacks](docs/images/infra-stacks.png)

```bash
cd infra/cdk && npm ci && npx cdk deploy --all
```

## Quick Start

```bash
# Install dependencies
make install

# Start local dev (LocalStack + Redis + API)
make dev

# Run tests
make test-all

# Build Docker image
make build

# Full Docker Compose stack
make up
```

## Project Structure

```
src/
├── config/          Config module + Joi validation
├── observability/   Pino logging, OTel tracing, CloudWatch EMF
├── common/          @WithRetry, @Traced decorators, filters
├── shortener/       Base62 encoding, URL CRUD, DTOs
├── redirect/        GET /:code hot path (302 + analytics)
├── cache/           L1 LRU + L2 Redis + consistent hash ring
├── analytics/       Click tracking, SQS worker, geo + device parsing
├── queue/           SQS service
├── storage/         DynamoDB service + schemas
└── health/          Health check endpoint
```

## Testing

```
8 test suites · 60 tests
├── unit/            Base62, LRU cache, consistent hash, cache service, shortener
├── integration/     Controllers (supertest), DynamoDB (aws-sdk-client-mock)
└── e2e/             Full redirect flow
```

## Documentation

Detailed diagrams and documentation available in the [`docs/`](docs/) folder:

- [**Architecture**](docs/architecture.md) — System overview, cache strategy, and CDK infrastructure stacks
- [**API Flows**](docs/api-flow.md) — Sequence diagrams for URL creation, redirect, and analytics processing
- [**Data Model**](docs/data-model.md) — DynamoDB table schemas, URL lifecycle, and ID generation flow
