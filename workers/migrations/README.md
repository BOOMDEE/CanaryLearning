# D1 migrations

Wrangler applies the ordered SQL files in this directory using the `DB` binding configured in the repository-root `wrangler.jsonc`. The first migration stores GitHub account metadata, hashed session tokens, short-lived OAuth state digests, and the current R2 snapshot pointer/size/revision only. It intentionally does not create tables for individual learning records or learning-content queries.

Apply locally with `npm run db:migrate:local`; apply to Cloudflare only after the D1 database ID and Cloudflare account are configured, using `npm run db:migrate:remote`. The remote command changes Cloudflare resources and is not run as part of local verification.
