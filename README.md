# Apex

Small Jira-style board for Shahkar Prep. Separate app, separate Supabase project.

## Set up

1. In the **Apex** Supabase project, open SQL Editor, paste [supabase/schema.sql](supabase/schema.sql) and run it once.
2. Copy `.env.example` to `.env.local` and fill it in.
3. `npm install`
4. `npm run add-user -- you@example.com` (or a short name, e.g. `hussain`). Open the link it prints to set the password.
5. `npm run dev`, then open http://localhost:3200

Add everyone else from the **Team** page. IDs that aren't on the team can't get in.

## Sync with Shahkar Prep

Apex reads and writes Shahkar Prep's `question_flags` and `feedback` tables with its secret key ([lib/sync.ts](lib/sync.ts)). Shahkar Prep has no Apex code.

- Every report becomes one ticket. The board syncs when it loads and every 20 seconds while open.
- A status change on either side moves the other:

| Apex | Flagged question | Feedback |
| --- | --- | --- |
| Backlog, To do | open | new |
| In progress | under review | in progress |
| Done | fixed (or no change needed) | resolved |

- Reports on the same question move together, as in Shahkar Prep's own flags queue.
- Finishing a flag notifies the students who reported it. Comments stay inside Apex; only "Answer the student" is sent.
- Done means "resolved" only. Fixing the question and re-scoring attempts still happen in Shahkar Prep.

## Host on Netlify

[netlify.toml](netlify.toml) holds the build settings. In Netlify, add every variable from `.env.example` under **Project configuration > Environment variables**, with `APP_URL` set to the site's own address (no trailing slash). Then redeploy: changed variables only apply to new deploys.
