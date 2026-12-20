# Frontend design

Use React, Vite, TypeScript, semantic HTML and Tailwind CSS. Organize src by features/auth, features/groups, features/assignments and features/reports. Share the API client, session provider, dialog, status badge and progress bar.

| Route | Main interaction |
|---|---|
| /login and /register | Sign in or register as a student. Redirect by server role |
| /student | Show group progress, upcoming deadlines and eligible assignment cards |
| /student/group | Create a group, view roster, add a member by email or ID as owner |
| /professor | Show eligible, confirmed and pending counts. Filter by assignment and drill into group rosters, including a separate ungrouped section |
| /professor/assignments | List assignments, create or edit title, description, due date, OneDrive URL and audience |

Open OneDrive in a new tab. On return, “Yes, I have submitted” opens a dialog naming the assignment and student. Cancel leaves the record untouched. Only “Confirm submission” sends PUT. Disable while pending, then display the server timestamp and refresh progress. Preserve retry on network failure.

Use stacked cards on small screens, labeled progress counts alongside colors, keyboard-accessible dialogs with focus restoration, and explicit loading, empty and error states. Keep JWTs in server-set cookies. Route guards support navigation. Express enforces permissions.

See [API and data design](../backend/ARCHITECTURE.md).
