# API documentation

- `openapi.yaml` is the OpenAPI 3.1 contract for the routes discovered in the current source.
- To render it, open [Swagger Editor](https://editor.swagger.io/) and import this file, or use Swagger UI with this file as its spec URL.
- Authentication: sign in through `POST /api/login`, retain the `guesthouse_care_session` cookie, then send the returned `csrf` value as `X-CSRF-Token` on state-changing requests. `GET /api/session` also returns the CSRF token.
- The API is same-origin and validates the `Origin` header for write requests. A Swagger UI instance hosted on another origin may therefore not be able to execute write operations unless it is configured and hosted appropriately.

## Audit notes (2026-12-05)

1. **Build blocker:** `build.mjs` rewrites the portal function declaration to accept a `user` parameter, while the original function body still declares `const user`. That redeclaration is a JavaScript syntax error in the generated bundle. Fix the rewrite and add a build check before treating the integrated Worker as deployable.
2. **Portal session integration:** the wrapper authenticates using the unified feedback session, but the portal worker still contains its own `mdp_session` cookie lookup and session-table authentication. The wrapper passes a user object, but the worker's local authentication code shadows that parameter. Align these authentication paths; otherwise the portal API may reject a valid unified session.
3. **Participant profile updates:** `PATCH /api/participant/profile` and officer participant PATCH routes intentionally return 403. The OpenAPI file marks them as locked rather than implying they work.
4. **Verification status:** this was a static source and migration review. The integration test source covers many role, route, and data-isolation cases, but I did not execute `npm test` against a checked-out runtime during this review.

## Suggested local checks

```bash
npm test
```

After fixing the portal integration, add an assertion that the generated `dist/server/index.js` parses successfully and add an integration test that exercises `/portal-api/dashboard` using the unified login cookie.
