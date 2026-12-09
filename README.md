# Lumen Quote SaaS

This folder is the deployable SaaS edition of Lumen Quote. Its workbench comes from Co2-Laser's `quote-workflow-updates` branch at commit `e22c8db54875299b97df1ed9846813476bc762b8`. This update includes Create and Update quote, the Modified quote status, job acceptance and progress, job folders, and materials Excel import and export. `public/original.html` is a byte-for-byte copy of the upstream HTML. `src/ui.mjs` integrates it with the SaaS workspace when the server starts.

## Run a local demo

Install Node.js 24 LTS and Docker with Compose. Start Docker, then open a terminal in this folder.

```sh
test -f .env || cp .env.example .env
docker compose up -d postgres mailpit
docker compose exec postgres pg_isready -U lumen -d lumen
npm ci
npm run migrate
npm test
npm start
```

Wait for Postgres to report that it is accepting connections before running the migration. The example uses host port `55432` to avoid conflicts with a PostgreSQL instance on `5432`. If you already have a local `.env`, make sure its `DATABASE_URL` uses the same port as `compose.yaml`.

Open [the local portal](http://localhost:3000). Choose **Create an account**, enter your email, then choose **Open local inbox**. Open the setup email in [Mailpit](http://localhost:8025) and follow its link. Name your workshop and choose a password. This verifies your email, signs you in, and opens the portal, which initially shows **Awaiting workshop approval**.

Mailpit captures messages from the local app, including password resets. It uses the address you enter, but keeps the message in the local inbox. For delivery to a real inbox, set `RESEND_API_KEY` and `EMAIL_FROM` for a verified sending domain, then restart the app. Resend takes priority over Mailpit. The local inbox is available only in a non-production app configured to run on loopback.

In a second terminal, approve the workshop and record a **simulated payment**. Substitute the email you signed up with. The example generates a period that includes today's UTC date. End dates are exclusive.

```sh
DEMO_EMAIL='you@example.com'
START=$(node -p 'new Date(Date.now()-86400000).toISOString().slice(0,10)')
END=$(node -p 'new Date(Date.now()+30*86400000).toISOString().slice(0,10)')
npm run admin -- list
OPERATOR_NAME=local-test npm run admin -- approve "$DEMO_EMAIL" "Local test"
OPERATOR_NAME=local-test npm run admin -- record-transfer "$DEMO_EMAIL" "DEMO-$(date +%s)" 2900 USD "$START" "$END"
```

Refresh the portal and choose **Open workspace**. Start a quote, add a part, save it, and reload. Try entering two different changes in two tabs opened at the same revision. The first write succeeds and the second prompts you to export the unsaved copy. To test a fresh customer record, log in in a private browser window using a different verified workshop.

The download button appears only after a paid period is active and the configured installer file exists. Use the Windows build below to supply it. The repository's older offline installer is unsuitable for this path.

## How it works

- Node serves the customer portal, the workbench, the authenticated workspace API, and the Stripe webhook endpoint. The web browser and WinForms/WebView2 use the same hosted workbench. The desktop shell retains Windows PDF, print, download, and backup integration.
- Local job folders use browser folder permissions and are available in Chrome or Edge on HTTPS or localhost. A folder selected on one device must be selected again on another. File contents stay on the device or drive you select. Folder labels are saved with the associated records. In a client without a folder picker, you can enter a folder location for the job sheet. To keep a PDF in the job folder, choose that folder when saving the PDF.
- PostgreSQL stores accounts, sessions, terms acceptance, workshops, settings, individual business records, billing periods, webhook events, and an operator audit log. Variable legacy fields are stored with each typed record in JSONB. The workspace API sends a versioned snapshot for compatibility with the existing UI. Writes take a workshop row lock, enforce the revision, and update the records in one transaction. Row-level security scopes settings and records to the workshop, including after reused database connections. A workshop currently has one owner account.
- Payment clearance is distinct from account approval. A verified paid period controls write and download access. Online editing is required. A failed Stripe renewal in `past_due` can get up to seven days of grace, measured from the last verified paid period. Cancellation keeps access through the paid period. After expiry, existing workspaces can read and export their data. Suspension denies access until lifted. A refund or dispute flags and reverses the corresponding period; support can review the event.
- The quote calculator uses the original pricing logic. The server recomputes quote totals on newly issued or re-saved quotes and stores the printable snapshot. The server checks new quote-backed invoice amounts against the issued quote and recalculates manual invoice totals when calculation inputs are available. Invoices store their presentation settings. Existing UI behavior permits deliberate invoice edits and deletions. It is not a regulated, immutable accounting ledger. The hosted workbench does not sync original drawings or allow offline editing. Drawing previews and dimensions follow the original behavior. Historical legacy records may lack original issue rates or branding.
- JSON backup import uses the existing **Settings → Backup & restore** screen. Export from the offline app first, keep the original backup, then import into an empty paid SaaS workshop. Import is a replacement of that workshop's records. Wait for the cloud save confirmation and check counts, totals, number prefixes, and historical PDFs before adopting it. For older records without snapshots, retain the original issued PDFs. The legacy pricing engine rounds monetary calculations to two decimal places. Pilot markets and currencies must match that behavior or receive a separate pricing update. A failed or conflicting write leaves the current edits open with an export option.

## Stage recurring billing

Use an eligible Stripe account and its test mode first. If your business cannot get a Stripe account, this project can accept manually approved bank transfers. An additional processor such as Razorpay requires its own checkout and webhook adapter.

1. Create a Stripe Product and a recurring **monthly** Price. Use one recurring price in the first release. For this implementation use automatic card collection, one quantity, and no trial, installment, or promotion that can produce a zero-amount invoice. Decide the price, currency, tax handling, and refund rules for your merchant entity before publishing pricing.
2. Activate Stripe's customer portal. Enable payment method updates and cancellation at period end. Disable plan switching for this one-plan release.
3. Set `STRIPE_SECRET_KEY` to the test key and `STRIPE_PRICE_ID` to your test price ID. Install the Stripe CLI, sign in and run the listener. Copy the displayed signing secret to `STRIPE_WEBHOOK_SECRET` and restart the app.
   
   ```sh
   stripe listen --forward-to http://localhost:3000/webhooks/stripe
   ```
4. Register and approve a fresh workshop. Choose **Subscribe monthly** and complete hosted Checkout in test mode. Return to the portal and refresh. Verify that workbench, write, and download access become available after the webhook worker processes payment. Confirm delivery and inspect the queue with `npm run admin -- billing-queue`.
5. In a staging test, verify a failed renewal, a successful renewal, a cancellation, and a refund. Replay a Stripe webhook and confirm the same invoice does not create a second paid period. Check that the actual approved workshop gains access and that a different workshop cannot edit it. The Checkout return itself never activates a subscription.
6. Turn off manual transfers in production if using Stripe exclusively. If keeping transfers, reconcile the money in the bank first, then use `record-transfer`. For a reversal, use `npm run admin -- revoke-transfer EMAIL REFERENCE "Reason"` with `OPERATOR_NAME` set. Manual transfer access does not auto-renew. Arrange reminders and confirm each new transfer.

[Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks) · [Stripe test cards](https://docs.stripe.com/testing) · [Stripe customer portal](https://docs.stripe.com/customer-management)

## Build and publish the Windows installer

Build on Windows x64 with PowerShell, .NET Framework 4.8, the Windows SDK SignTool, and access to a public-trust code signing certificate in the Windows certificate store. Install or deploy the [Evergreen WebView2 Runtime](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution). The app prompts for WebView2 if it is missing.

```powershell
powershell -NoProfile -File desktop\build.ps1 -ServiceOrigin https://lumen.yourdomain.com -Version 1.0.0.0 -SignerThumbprint YOUR_CERT_THUMBPRINT
```

If SignTool is outside your `PATH`, pass `-SignTool C:\path\to\signtool.exe`. The script signs and verifies the desktop binary before embedding it in the installer, then signs and verifies the installer and prints its SHA-256 hash. For a private staging test, `-Development` permits an unsigned build and allows HTTP only for a loopback host. Keep that installer off the production server.

On clean Windows 11 x64, run `desktop\dist\Lumen Quote Setup.exe`. Check install, sign-in, backup import, drawing preview, PDF output, and upgrade. Copy the signed `Lumen Quote Setup.exe` to the server's `downloads/` folder. Keep the release hash with your release records. The Windows host embeds the production origin and loads the workbench from it, so UI deployments update centrally. For desktop-shell changes, publish a new signed setup file and have customers run it over the previous version.

## Deploy to production

1. **Prepare business accounts.** Secure your domain, an approved merchant account, an email-sending domain verified with Resend, and Windows code signing. Publish the subscription terms, privacy policy, pricing and customer-support contact for your selling entity. Set a retention and export policy and confirm tax treatment with your accountant before accepting money. Host the policies on your public business website and use those HTTPS URLs at deployment.
2. **Set up PostgreSQL.** Provision a managed database with encrypted storage, verified TLS, a restricted network, monitoring, and point-in-time recovery. Create an owner/migration login and a separate runtime login called `lumen_app`; keep the runtime login outside owner or administrative roles. Use your database provider's verified TLS connection string and CA settings. From a machine with database access, run the steps below. Supply both connection strings through environment variables, and set the runtime password through your secrets manager or the interactive PostgreSQL password prompt.
   
   ```sql
   CREATE ROLE lumen_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
   ```
   
   ```sh
   # Set MIGRATION_DATABASE_URL to the owner connection string first.
   npm ci
   npm run migrate
   psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f db/grants.sql
   ```
   
   If the provider restricts database connection permission, also grant CONNECT on the application database. Put only the `lumen_app` connection string in `DATABASE_URL` for the running service. Perform database administration using your named operator account with MFA on the hosting or SSH access path. `OPERATOR_NAME` adds the operator identity to audit records. The included operator CLI is intended to run from a trusted admin shell.
3. **Configure production secrets.** Set `NODE_ENV=production`, `APP_ORIGIN=https://lumen.yourdomain.com`, `LUMEN_DOMAIN=lumen.yourdomain.com`, the runtime `DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, public HTTPS `TOS_URL` and `PRIVACY_URL`, and versioned `TOS_VERSION`. Keep `REQUIRE_APPROVAL=1` for the first launch. Set the live Stripe secret, live recurring price ID, and endpoint signing secret. Do not share these with customers or bundle them in the installer. Restrict access to the server environment file and exclude it from backups that will leave the operator's control.
4. **Start the service.** Point DNS to the host, allow inbound 80 and 443, and keep the Node and database ports off the public network. Start Compose. Caddy obtains the HTTPS certificate and forwards to the private app service. Use the included setup on a single host, or configure your hosting platform with the same HTTPS and private-network behavior.

   ```sh
   docker compose -f compose.production.yaml up -d --build
   docker compose -f compose.production.yaml ps
   curl -fsS https://lumen.yourdomain.com/health
   ```
5. **Register the live webhook.** In Stripe, add `https://lumen.yourdomain.com/webhooks/stripe` for your own account with `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, and `charge.dispute.created`. Keep the production signing secret distinct from your Stripe CLI secret. Deliver the Windows installer and complete the launch checklist below.

## Operate and verify the service

- Approve verified workshops via `npm run admin -- approve EMAIL "Reason"`. Use `list` for workshop IDs and `suspend` or `unsuspend` with a reason for support interventions. The owner manages card details and cancellation in Stripe's portal.
- Check `npm run admin -- billing-queue` and provider webhook delivery daily during the pilot. Failed processing retries with backoff. For missed events or when fixing an integration issue, compare Stripe's invoices and charges to `billing_periods` and resend the relevant event from Stripe. Reconcile bank transfers to the bank statement. Configure alerts for persistent webhook failures, HTTP health outages, and missing backups.
- Confirm that no tokens, passwords, customer documents, or webhook payloads enter public logs. Set a retention window for billing-event payloads and account data appropriate to your obligations. Protect database exports as customer data. Practice recovering to a new database, verify record counts and billing state, then switch service traffic only after validating the restore.
- For updates, take a recovery point, try migrations in staging, build and deploy a tagged version, and verify a quote save, webhook delivery, and the installer download. For a server rollback, deploy the previous image only if its schema is compatible. Keep copies of signed installer releases separately.
- Before market launch, test real email delivery, a live subscription by an authorized pilot customer, verified renewal and cancellation, signed Windows installation and upgrade, cross-workshop access denial, backup restore, and customer export after cancellation. Review authentication, billing, tenant isolation, invoice history, and Desktop/WebView2 behavior with a second reviewer. Run the first launch as a small paid pilot.

The deployment still needs your live billing and email accounts, domain, database host, Windows signing access, and published policies. This project implements a single-workshop-owner, online service with a one-plan billing model. Collaborative seats, multi-device drawing files, automated tax calculations, and offline edits are separate product work.
