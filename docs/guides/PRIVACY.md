# Privacy

Guest learning data remains in the browser's IndexedDB until the learner
chooses to export, reset, or sign in and synchronize. Authenticated sync is
scoped to the session user and returns private data with `no-store`.

Public portfolios use an explicit allow-list serializer. Email addresses,
provider identifiers, internal user IDs, device IDs, notes, quiz answers,
study sessions, conflicts, weakness signals, and unpublished evidence are not
public fields.

Authenticated learners can permanently delete their application account and
synchronized learning data from Settings. The deletion is performed
transactionally and removes the application user, Auth.js sessions and account
links, devices, portfolio data, progress, notes, study history, assessments,
project evidence, roadmap state, review history, and synchronization records.
Local IndexedDB data is reset after the cloud deletion succeeds. OAuth provider
accounts are external and are never implied to be deleted by this application.

## Usage analytics

The production deployment uses Vercel Web Analytics, a cookieless page-view
measurement service. The redaction policy in `src/lib/analytics/web-analytics-privacy.ts`
is unit-tested and applied to every event before it leaves the browser:

- Private routes are never measured: `/settings` (account, API keys, data
  management) and `/onboarding` (personal goals and availability) are excluded
  entirely.
- Identifiable dynamic segments are normalized: public portfolio URLs are
  recorded as `/portfolio/~username` rather than the real username.
- All query parameters and hash fragments are stripped, so callback URLs,
  OAuth parameters and any future sensitive parameter can never be captured.
- Malformed input and inaccessible browser storage fail closed: no event is
  transmitted when the privacy checks cannot complete.

Only the redacted page path, referrer, and coarse device/browser/country data
is measured. Learner records, notes, progress, study sessions, quiz answers,
authentication tokens and personal learning information are never attached to
analytics events; no custom events are used. Learners can opt out at any time
in Settings → Privacy, or by setting the documented `va-disable` flag in
browser local storage; opting out drops every event client-side.

### Technical enforcement detail

The analytics integration is hardened beyond the SDK defaults:

- The tracker script is never downloaded for opted-out browsers — opt-out prevents loading rather than merely dropping events.
- Dynamic route segments that could identify a person (such as public portfolio usernames, including percent-encoded forms) are normalized to placeholders before the SDK receives them, covering both the event URL and the route label.
- The site-wide `Referrer-Policy` is `strict-origin`, so no request — including analytics beacons — ever carries your page URLs in HTTP Referer headers.
- Opting out in Settings takes effect in memory immediately, even if browser storage is unavailable; the toggle reports honestly when a preference could not be persisted.
