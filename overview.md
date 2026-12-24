# API reference

Read your organization's findings, issues, attack paths, SBOMs and compliance standing from Guardara AI. New here? Start with the [quickstart](https://developer.guardara.ai/quickstart/).

## Base URL

```text
https://www.guardara.ai/api/v1
```

The API is REST over HTTPS and returns JSON. It is read-only: every request is a `GET`, and nothing you send changes your data. This site holds only the documentation, so send your requests to `www.guardara.ai`.

## Authentication

Send an API token with every request:

```text
Authorization: Bearer gapi_...
```

Owners and admins create tokens in Guardara AI under **Settings → API**. A token reads only the organization it was created in, and only what its scopes allow. [Authentication](https://developer.guardara.ai/authentication/) has the details.

<!-- scopes -->

## Endpoints

<!-- endpoints -->

## Paging

Findings, cloud checks, issues and SBOMs come in pages. Each answer has a `data` list and a `next_cursor`: pass the cursor as `after` to get the next page, until it is `null`. `limit` sets the page size, from 1 to 500, and is 100 if you leave it out.

To fetch only what changed in findings, cloud checks and issues, pass `updated_since`. [Paging and syncing](https://developer.guardara.ai/paging/) shows how to do that without missing records.

## Rate limit

A token can make 120 requests a minute. After that the API answers `429`, and `Retry-After` says how many seconds to wait. The [SDKs](https://developer.guardara.ai/sdks/) wait and retry for you.

## Errors

An error is a JSON object with one field, `error`, that says what went wrong. See [errors and rate limits](https://developer.guardara.ai/errors/) for what to do about each one.

<!-- errors -->

## Conventions

- Unknown parameters are refused with `400`, so a mistyped filter never returns the wrong records.
- Write your code so that a new field, or a new value of one such as `domain`, does not break it.
- Times are UTC in RFC 3339 format, such as `2026-12-20T06:02:11Z`. Those of attack paths are written as `2026-12-20 06:02:11`.
- Field names are in snake_case. Attack paths and fixes use camelCase, except for `public_ip` and `public_access`. So do three counts in compliance: `inReview`, `noResults` and `needsEvidence`.
- Titles, resource names and tags come from the systems that were scanned. Escape them before you show them in a page or put them in a query.

## OpenAPI

The whole API is described in one OpenAPI 3.1 file, which this reference and the SDKs' types are made from. Import it into Postman or a code generator: [openapi.yaml](https://api.guardara.ai/openapi.yaml) or [openapi.json](https://api.guardara.ai/openapi.json).
