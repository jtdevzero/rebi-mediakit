# REBI Business OS – Cloudflare Worker + D1

This is a private CRM persistence service, separate from the public 335-brand research seed.

## Deploy requirements

The repository needs GitHub Actions secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `REBI_ACCESS_PIN`, and a random `REBI_RATE_SALT`. The first temporary PIN may be `1234`, but it is **not appropriate for real confidential customer data**. Set a longer credential before entering sensitive contacts or finances.

The workflow provisions an isolated D1 database named `rebi-business-os-data`, runs `schema.sql` and deploys `rebi-business-os-api` to Cloudflare Workers. Verify `/api/health` and login before setting `window.REBI_CLOUDFLARE_API` in `business-os/config.js` to the verified Worker origin.

Only activate the frontend URL after deployment and GET/PUT regression checks pass. The frontend keeps the existing local demo fallback until configured. The API uses a server-side PIN, five failed attempts per IP per 15 minutes, expiring random session tokens and optimistic revision checks; the browser keeps a token in sessionStorage (tab-scoped), not in the repository.

**Operational limits:** One shared REBI workspace, one common PIN, no user-level audit trail, no granular permissions or automatic merge of concurrent edits. HTTP 409 explicitly blocks silent overwrites. These limitations must be resolved before treating it as production-grade identity and access management.
