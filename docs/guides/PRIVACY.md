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
measurement service. It records only the page path, referrer, and coarse
device/browser/country data. Before any event leaves the browser, all query
parameters and hash fragments are stripped (`src/components/web-analytics.tsx`),
so callback URLs and parameters are never captured. Learner records, notes,
progress, study sessions, quiz answers, authentication tokens and personal
learning information are never attached to analytics events; no custom events
are used. Learners can opt out entirely by setting the `va-disable` flag in
browser local storage.
