# Payment and event operations

## Production configuration

- The registration fee is fixed on the server at ₹799 (79,900 paise). Razorpay credentials and the webhook secret live in Supabase Vault. Keep them out of Git and browser code.
- Razorpay sends `payment.captured` and `order.paid` to `registration-payment?action=webhook`. Keep the webhook enabled and check failed deliveries in Razorpay's dashboard.
- Supabase Cron runs `axolotl-payment-reconcile` once a minute. Its Vault key can call only the bounded reconciliation action; it is separate from the Razorpay and service-role credentials.
- The event prompt starts locked. Admins must save a draft, then publish or schedule it in **Admin → Event controls**. Scheduled publication is decided by database time. Announcements expire from participant view within seven days.

## Payment recovery

1. Search the participant, order reference, or payment reference in **Admin → Payments**.
2. Inspect the transaction ledger and open issue. Use **Recheck with Razorpay** for an unresolved order. This action reads the gateway; it does not charge or mark anyone paid on its own.
3. If Razorpay reports capture but the site still shows pending, check Edge Function and webhook logs. The scheduled job retries due orders with a bounded attempt count and logs discrepancies for review.
4. For a duplicate capture or refund, use Razorpay's refund workflow and record the provider evidence in the issue resolution note. Do not issue a second refund from the site or manually alter registration status.
5. Participants can use **Check payment status** on their payment card. When verification is pending, they should not start another payment.

Every gateway transaction has a unique payment ID. Captures and registration confirmation are recorded atomically. Webhook event IDs prevent replay. A duplicate capture is kept in the ledger and flagged for review.

## Event rollback

- To remove a published prompt from participant view, use **Unpublish** in Event controls. This keeps the version history and audit log.
- To stop a scheduled reveal, use **Cancel scheduled reveal**.
- To remove an announcement, use **Archive**. Its read history remains intact.
- To halt Showdown, use the audited submission and voting controls in Event controls. Do not edit schedule rows by hand during the event.
- To pause automatic payment recovery during an incident, run `select cron.unschedule('axolotl-payment-reconcile');` as a database administrator. Webhooks and participant status checks remain available. Restore the schedule from the versioned migration after resolving the incident.

## Verification and limits

The isolated database suite covers gateway capture, duplicate and replay handling, role boundaries, event draft privacy, publication timing, announcement expiry, Showdown eligibility, voting, keyword validation, and filtering. The scheduled recovery endpoint was observed returning HTTP 200 in production after processing due orders. A live Razorpay charge and refund have **not** been exercised as part of this change; confirm those with a controlled transaction and the Razorpay dashboard before public launch. An HTTP 200 from Cron confirms the recovery worker ran, not that any particular participant paid.
