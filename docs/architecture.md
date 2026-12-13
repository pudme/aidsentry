# Architecture

AidSentry is a serverless TypeScript monorepo. Local mode runs the same Hono handlers as Lambda behind a small Node HTTP adapter.

```mermaid
flowchart LR
  Browser -->|HTTPS| CloudFront
  CloudFront -->|/| WebBucket[(S3 web)]
  CloudFront -->|/api/*| HttpApi[API Gateway HTTP API]
  HttpApi --> ApiLambda[API Lambda]
  ApiLambda --> DDB[(DynamoDB)]
  ApiLambda --> Evidence[(S3 evidence/docs)]
  ApiLambda --> SES[SES]
  Cognito[Cognito User Pool] --> HttpApi
  Browser --> Cognito
  Scheduler[EventBridge Scheduler] --> JobsLambda[Jobs Lambda]
  JobsLambda --> DDB
  JobsLambda --> SES
```

## Local stack

```mermaid
flowchart LR
  Vite[Vite web :4318] -->|proxy /api| Api[Local Hono :4317]
  Api --> Memory[(In-memory or DynamoDB Local)]
  Api --> Outbox[(.local/outbox)]
  Api --> Files[(.local/s3)]
  Vite --> Config[/config.local.json/]
```

## Auth trust boundary

- `orgId` and `role` enter tokens only from Cognito pre-token-generation (AWS) or `LocalAuthService` (local).
- The app client cannot write `custom:orgId`.
- API authorization reads claims from the verified JWT only — never from request body or query.
