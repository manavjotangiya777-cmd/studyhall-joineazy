# Analytics

Open Analytics on either dashboard. Reports load on entry, when returning to a visible tab, and every 30 seconds while visible. Assignment selection changes the scope of the report. Browser Back, Forward and reload preserve the dashboard section.

## Student

GET /api/reports/me returns personal counts, eligible assignments with personal confirmation timestamps, and anonymous counts for the current group. A group finishes an assignment when all current members confirm. Students without a group see global assignments and their own progress.

## Professor

GET /api/reports returns assignments, summary, groups and entries. Use GET /api/reports?assignmentId=42 to scope the report to one assignment. Group selection, name or ID search and status filters narrow the student list only.

Each eligible student and assignment pair counts once. Completion is confirmed pairs divided by eligible pairs. Late submissions count as submitted. Overdue means pending after the due date. Global work includes ungrouped students. Group completion counts fully confirmed assignments separately from the percentage of member confirmations. All counts use current memberships and current deadlines. Reports track student declarations and do not inspect OneDrive files.

The API uses session cookies and returns 401 for missing authentication and 403 for the wrong role. Reports use existing tables and need no migration.

## Tests

Run npm test in backend, then npm run build and npm test in frontend. Tests use temporary databases on local PostgreSQL port 5432 and Microsoft Edge. Docker data on port 5433 is separate.
