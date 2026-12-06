# Day-Check Settings page

## Files
- `templates/settings.html`
- `static/css/settings.css`
- `static/js/settings.js`

## Installation
Copy these files into the matching folders in your Flask project. Keep your existing
`static/css/style.css`; the settings stylesheet loads after it and scopes page styles
under `.dc-settings-page`.

## Flask endpoint names
The template currently references these endpoint names:
`dashboard`, `daily_tracker`, `routine_management`, `records_reports`, `settings`, `profile`.
Change only the `url_for(...)` endpoint strings in `settings.html` if your application
uses different view-function names. The logged-in display uses
`current_user.username|default('Account', true)` and the footer uses
`current_year|default(2026)`; adjust those Jinja expressions to match your context.

## Frontend behavior
- Six CSS-variable themes and Light / Dark / System mode.
- Preview / apply / cancel theme workflow.
- Immediate compact mode, sidebar layout, quote visibility, animation, and font-size behavior.
- Tracker, notification, privacy, and reminder controls.
- Save, discard, reset, clear display preferences, confirmation dialog.
- Development-only persistence via `localStorage` key `dayCheck.userSettings.v1`.
- Data export and policy/help links intentionally remain integration placeholders.

## Backend integration
Suggested endpoints:
- `GET /settings/preferences`: return the authenticated user's settings as JSON.
- `POST /settings/preferences`: validate and persist submitted settings for `current_user.id`.
- `POST /settings/reset`: restore server defaults for the authenticated user.
- `GET /settings/export-data`: authorize and stream a user-scoped export.

Use `fetch(url, { method, credentials: 'same-origin', headers: {'Content-Type':'application/json',
'X-CSRFToken': csrfToken}, body: JSON.stringify(settings) })` for POST requests.
Add CSRF protection, server-side validation, authorization by logged-in user, and safe
allow-lists for theme IDs, enum values, booleans, and notification keys. Do not trust
client-supplied user IDs.

## Important
This is frontend-only. Browser storage is for development convenience, not secure,
cross-device, multi-user persistence. Notifications require a scheduler/worker and a
delivery mechanism (browser push permission/service worker, email, or another channel).
The "activity history tracking" preference must be enforced by backend write logic; a
frontend toggle alone cannot stop server-side event recording.
