# MDP Connect API documentation and audit

## Swagger UI

- `openapi.json` is the canonical OpenAPI 3.1 specification. It was generated as JSON and parsed with `JSON.parse` before commit.
- `index.html` loads Swagger UI and points it to `./openapi.json`.
- To preview locally, serve the `docs/` directory over HTTP and open `index.html`. Opening the file directly may be blocked by browser security rules.
- The UI uses the public Swagger UI distribution CDN. For a production documentation site, pin and self-host the Swagger UI assets rather than depending on an unpinned CDN URL.
- Sign in with `POST /api/login`, retain the HttpOnly `guesthouse_care_session` cookie, and use the returned `csrf` value in `X-CSRF-Token` for state-changing requests. `GET /api/session` also returns the CSRF token.
- The application enforces same-origin checks for writes. Host Swagger UI on the same origin as the API if you want its Try it out feature to execute write operations.

## Audit correction

The earlier audit note claiming a duplicate `user` declaration and a conflicting portal session is **withdrawn**. Inspection of `build.mjs` shows that its source transformation removes the portal worker's legacy config/login/session block before injecting the authenticated user argument. The generated portal API therefore uses the unified session supplied by `portalRoute`; the alleged redeclaration is not present in the generated function. The portal integration tests in `tests/integration.mjs` exercise the shared session and role checks.

## Verified from source

- The feedback API authenticates through the `guesthouse_care_session` cookie and checks the CSRF token for mutations.
- Portal requests are authenticated by the shared service before the portal worker is called. The portal worker receives a role-mapped user record.
- City writes require an Officer session; city visit registration requires a Guest session.
- Request and complaint updates use version checks to reject stale concurrent updates.
- Profile PATCH endpoints deliberately return HTTP 403. They are documented as disabled and have not been opened up because the source explicitly locks those operations.

## Database review

The checked-in migration journal contains seven ordered SQL migrations. The schema covers authentication, users, enrolments/programmes, accommodation stays, feedback, complaints, notifications, portal schedules/announcements/tickets/messages, city documents/registrations, and programme guides. The migration files define primary keys, unique indexes, foreign keys, and supporting indexes. No live database credentials or production D1 instance were available for a live data-integrity check.

## Test status

The repository's `npm test` script builds the Worker and runs `tests/integration.mjs`. A CI workflow has been added to run that command on pushes and pull requests. Do not describe the application as production-verified until the workflow has completed successfully and the deployment environment has been smoke-tested.
