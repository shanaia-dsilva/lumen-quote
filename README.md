# Ida Lume SaaS

This folder is the deployable SaaS edition of Ida Lume. Its current workbench design comes from Co2-Laser's `quote-workflow-updates` branch at commit `b8c8710a372f0d889da9b9468f79bbe65dd3de37`. The markup, original styles and browser module live in `src/workbench/`. The browser and server import the same pricing module. Home, Quotes, job priorities, the Laser Cutting list, and print styles follow the imported design.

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

The download button appears during an active trial or paid period when the configured installer file exists. Use the Windows build below to supply it. The repository's older offline installer is unsuitable for this path.

## Install the web app

Sign in, choose **Open web app**, then use the browser’s **Install** action. Test in Chrome or Edge on macOS, Windows, or Linux. The app uses HTTPS in production and also works on `localhost` for development. The same account, billing and workshop records are shared with the Windows desktop app.

To work on the current quote draft offline, open the workbench’s information menu and choose **Enable offline drafts** on a trusted device. Reopen Ida Lume offline to edit the draft. The offline shell and the opted-in draft and pricing inputs are stored locally. The editor can reopen offline for up to 24 hours from the last online confirmation, subject to the trial or paid access end. Sign in and reopen online to sync. If the online draft changed, Ida Lume preserves both copies and offers explicit recovery. Final quotes and invoices are issued online.

New drawing uploads and eligible files already cached on a device share through the workshop database when that device opens Ida Lume online. A drawing can be up to 8 MB and each workshop has 256 MiB of shared drawing storage. Only drawing files are shared by this feature. Other job-folder documents stay on the device or drive you selected. PostgreSQL backups include the shared drawings.

## Admin sign-in

Run `npm run migrate`, then create your first operator from the server terminal. Use your own email address. It can also belong to a workshop account because the two sign-ins use separate credentials and sessions.

```sh
npm run admin -- invite-operator you@example.com
```

Open the single-use link printed in the terminal within 30 minutes and choose an operator password. On later visits, use [Admin sign-in](http://localhost:3000/admin/login). The dashboard lists verified workshops. Open one to approve or suspend it, view subscriptions and paid periods, and record or reverse confirmed bank transfers when enabled. Stripe cancellations, refunds, and card payment changes are handled in Stripe. Suspending access does not cancel Stripe billing. Each dashboard action records the operator and time. If an operator loses their password, use `npm run admin -- reset-operator EMAIL` to revoke their old password and sessions and generate a fresh setup link.

For a production admin portal, create a separate PostgreSQL login called `lumen_operator` and apply `db/operator-grants.sql` after migrations. Set `OPERATOR_DATABASE_URL` on the app. Use the migration credentials from a trusted terminal when provisioning operators, and keep those credentials out of the running application. Put production `/admin` behind your staff access gateway with MFA. The local admin portal is available on loopback by default.

## How it works

- Node serves the customer portal, the workbench, the authenticated workspace API, and the Stripe webhook endpoint. The web browser and WinForms/WebView2 use the same hosted workbench. The desktop shell retains Windows PDF, print, download, and backup integration.
- Local job folders use browser folder permissions and are available in Chrome or Edge on HTTPS or localhost. A folder selected on one device must be selected again on another. File contents stay on the device or drive you select. Folder labels are saved with the associated records. In a client without a folder picker, you can enter a folder location for the job sheet. To keep a PDF in the job folder, choose that folder when saving the PDF.
- PostgreSQL stores accounts, sessions, terms acceptance, workshops, settings, individual business records, billing periods, webhook events, and an operator audit log. Variable legacy fields are stored with each typed record in JSONB. The workspace API sends a versioned snapshot for compatibility with the existing UI. Writes take a workshop row lock, enforce the revision, and update the records in one transaction. Row-level security scopes settings and records to the workshop, including after reused database connections. A workshop currently has one owner account.
- Stripe starts the seven-day trial after the customer completes hosted Checkout. The trial gives editing and installer access. The first cleared monthly invoice approves the workshop and starts paid access in one transaction. A failed first payment ends editing when the trial expires. A failed renewal in `past_due` can get up to seven days of grace, measured from the last verified paid period. Cancellation keeps access through the confirmed trial or paid period when scheduled at period end. After expiry, existing workspaces can read and export their data. Suspension denies access until lifted. A refund or dispute flags and reverses the corresponding paid period.
- The quote calculator uses the original pricing logic. The server recomputes quote totals on newly issued or re-saved quotes and stores the printable snapshot. The server checks new quote-backed invoice amounts against the issued quote and recalculates manual invoice totals when calculation inputs are available. Invoices store their presentation settings. Existing UI behavior permits deliberate invoice edits and deletions. It is not a regulated, immutable accounting ledger. Drawing previews and dimensions follow the original behavior. Historical legacy records may lack original issue rates or branding.
- JSON backup import uses the existing **Settings → Backup & restore** screen. Export from the offline app first, keep the original backup, then import into an empty paid SaaS workshop. Import is a replacement of that workshop's records. Wait for the cloud save confirmation and check counts, totals, number prefixes, and historical PDFs before adopting it. For older records without snapshots, retain the original issued PDFs. The legacy pricing engine rounds monetary calculations to two decimal places. Pilot markets and currencies must match that behavior or receive a separate pricing update. A failed or conflicting write leaves the current edits open with an export option.

## Stage recurring billing

Use an eligible Stripe account and its test mode first. If your business cannot get a Stripe account, this project can accept manually approved bank transfers. An additional processor such as Razorpay requires its own checkout and webhook adapter.

1. Select **Accept online payments** and **Create subscriptions** in Stripe. In a sandbox, create a Ida Lume Product and one recurring **monthly** Price. For a ₹1 demo, choose INR and ₹1 if your sandbox supports it. Use automatic card collection and one quantity. The app attaches the seven-day trial at Checkout. Decide the live price, currency, tax handling, and refund rules before publishing pricing.
2. Activate Stripe's customer portal in the same sandbox. Enable payment method updates and cancellation at period end. Disable plan switching for this one-plan release. Enable Stripe's trial-ending and failed-payment notices in billing settings and review the Checkout disclosure before launch.
3. Set `STRIPE_SECRET_KEY` to the sandbox key and `STRIPE_PRICE_ID` to your sandbox price ID. Install the Stripe CLI, run `stripe login`, then start the listener below. Copy its displayed signing secret to `STRIPE_WEBHOOK_SECRET`. Run `npm run migrate` and restart the app.
   
   ```sh
   stripe listen --all-snapshot --forward-to http://localhost:3000/webhooks/stripe
   ```
4. Register and verify a fresh workshop. Under **Subscription** on **Your account**, choose **Start 7-day free trial** and complete hosted Checkout with a Stripe test card. Verify the account shows **Free trial** once the webhook arrives. Confirm the zero-value invoice leaves approval pending and creates no paid period. Use **Manage billing** for invoices and payment details, or **Cancel plan** to open the Stripe confirmation screen.
5. To test the first payment without waiting a week, end the trial on that same subscription in the sandbox. Verify the first paid invoice switches the workshop to **Active** and approves it automatically. Test a failed first payment, a renewal, a cancellation, and a refund. Replay a webhook and confirm the same invoice creates just one paid period. Inspect delays with `npm run admin -- billing-queue`.
6. Turn off manual transfers in production if using Stripe exclusively. If keeping transfers, reconcile the money in the bank first, then use `record-transfer`. For a reversal, use `npm run admin -- revoke-transfer EMAIL REFERENCE "Reason"` with `OPERATOR_NAME` set. Manual transfer access does not auto-renew. Arrange reminders and confirm each new transfer.

[Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks) · [Stripe test cards](https://docs.stripe.com/testing) · [Stripe customer portal](https://docs.stripe.com/customer-management)

## Build and publish the Windows installer

Build on Windows x64 with PowerShell, .NET Framework 4.8, the Windows SDK SignTool, and access to a public-trust code signing certificate in the Windows certificate store. Install or deploy the [Evergreen WebView2 Runtime](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution). The app prompts for WebView2 if it is missing.

```powershell
powershell -NoProfile -File desktop\build.ps1 -ServiceOrigin https://lumen.yourdomain.com -Version 1.0.0.0 -SignerThumbprint YOUR_CERT_THUMBPRINT
```

If SignTool is outside your `PATH`, pass `-SignTool C:\path\to\signtool.exe`. The script signs and verifies the desktop binary before embedding it in the installer, then signs and verifies the installer and prints its SHA-256 hash. For a private staging test, `-Development` permits an unsigned build and allows HTTP only for a loopback host. Keep that installer off the production server.

On clean Windows 11 x64, run `desktop\dist\Ida Lume Setup.exe`. Check install, sign-in, backup import, drawing preview, PDF output, and upgrade. Copy the signed `Ida Lume Setup.exe` to the server's `downloads/` folder. Keep the release hash with your release records. The Windows host embeds the production origin and loads the workbench from it, so UI deployments update centrally. For desktop-shell changes, publish a new signed setup file and have customers run it over the previous version.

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
   
   Reapply `db/grants.sql` after deployment migrations that add tables, including the shared drawing migration. If the provider restricts database connection permission, also grant CONNECT on the application database. Put only the `lumen_app` connection string in `DATABASE_URL` for the running service. Perform database administration using your named operator account with MFA on the hosting or SSH access path. `OPERATOR_NAME` adds the operator identity to audit records. The included operator CLI is intended to run from a trusted admin shell.
3. **Configure production secrets.** Set `NODE_ENV=production`, `APP_ORIGIN=https://lumen.yourdomain.com`, `LUMEN_DOMAIN=lumen.yourdomain.com`, the runtime `DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, public HTTPS `TOS_URL` and `PRIVACY_URL`, and versioned `TOS_VERSION`. Set the live Stripe secret, live recurring price ID, and endpoint signing secret. Keep `REQUIRE_APPROVAL=1` if offering bank transfers with manual approval. Store credentials in the server environment.
4. **Start the service.** Point DNS to the host, allow inbound 80 and 443, and keep the Node and database ports off the public network. Start Compose. Caddy obtains the HTTPS certificate and forwards to the private app service. Use the included setup on a single host, or configure your hosting platform with the same HTTPS and private-network behavior.

   ```sh
   docker compose -f compose.production.yaml up -d --build
   docker compose -f compose.production.yaml ps
   curl -fsS https://lumen.yourdomain.com/health
   ```
5. **Register the live webhook.** In Stripe, add `https://lumen.yourdomain.com/webhooks/stripe` for your own account with `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, and `charge.dispute.created`. Put this endpoint's signing secret in the production environment. Deliver the Windows installer and complete the launch checklist below.

## Operate and verify the service

- Stripe approves workshops after the first successful payment. For a manually billed workshop, use `npm run admin -- approve EMAIL "Reason"` when approval is required. Use `list` for workshop IDs and `suspend` or `unsuspend` with a reason for support interventions. The owner manages card details and cancellation in Stripe's portal.
- Check `npm run admin -- billing-queue` and provider webhook delivery daily during the pilot. Failed processing retries with backoff. For missed events or when fixing an integration issue, compare Stripe's invoices and charges to `billing_periods` and resend the relevant event from Stripe. Reconcile bank transfers to the bank statement. Configure alerts for persistent webhook failures, HTTP health outages, and missing backups.
- Confirm that no tokens, passwords, customer documents, or webhook payloads enter public logs. Set a retention window for billing-event payloads and account data appropriate to your obligations. Protect database exports as customer data. Practice recovering to a new database, verify record counts and billing state, then switch service traffic only after validating the restore.
- For updates, take a recovery point, try migrations in staging, build and deploy a tagged version, and verify a quote save, webhook delivery, and the installer download. For a server rollback, deploy the previous image only if its schema is compatible. Keep copies of signed installer releases separately.
- Before market launch, test real email delivery, a live subscription by an authorized pilot customer, verified renewal and cancellation, signed Windows installation and upgrade, cross-workshop access denial, backup restore, and customer export after cancellation. Review authentication, billing, tenant isolation, invoice history, and Desktop/WebView2 behavior with a second reviewer. Run the first launch as a small paid pilot.

The deployment still needs your live billing and email accounts, domain, database host, Windows signing access, and published policies. This project supports one owner per workshop and a one-plan billing model. Collaborative seats, automated tax calculations, and offline work beyond the active quote draft are separate product work.
