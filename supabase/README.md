# Supabase setup for Econ Studio

Status: prepared, NOT installed or deployed. The public project URL and publishable
key are configured with `submissionsEnabled: false`. No live collection is enabled.
Supabase hosts this submission service; a separate Alibaba server is not needed
for submissions/peer assessment. Paid AI features still use their existing backend.

## 1. Install database and private image bucket

Open your Supabase project → **SQL Editor → New query**. Paste all of
[`migrations/202612090001_submissions.sql`](migrations/202612090001_submissions.sql)
and click **Run**. This creates private tables, service-only functions and a
private `econ-diagrams` bucket. It does not create public read/write policies.
Never disable row-level security or make the bucket public to fix an error.

## 2. Teacher accounts

To KEEP the earlier prepared Teacher 1–10 keys, an administrator must import the
IDs/names/key hashes from the existing private `teachers.json` into `econ_teachers`.
The registry and raw handouts are not committed here. No account was imported by
this code update. Do not paste raw teacher keys into GitHub or chat.

Alternatively, if you have not distributed the earlier keys, run
[`create-teachers.sql`](create-teachers.sql) in another SQL Editor query. It
creates NEW Teacher 1–10 login keys and returns them to you once. Save the results
privately and give each teacher their own key. These keys replace the earlier
prepared keys for the Supabase service; the script refuses to modify any existing
roster. Supabase SQL query history may retain its result, so restrict dashboard
access to school administrators.

## 3. Set the class code

Supabase → **Edge Functions → Secrets**. Add:

- `STUDENT_CLASS_CODE`: a private, random class code of at least 8 characters; use
  a long random code from your password manager. Share it with students.
- `SUBMISSION_ALLOWED_ORIGINS`: `https://andrewcraigbeijing.github.io`

The function uses Supabase's automatically provided `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY`. Do not put the service-role key in the website,
repository or this chat. No AI keys are needed for submissions.

## 4. Deploy the Edge Function through GitHub

1. In your Supabase **account settings → Access Tokens**, create a personal
   access token for deployment. This is secret (unlike the publishable key).
2. Open your GitHub repository → **Settings → Secrets and variables → Actions →
   New repository secret**. Name it `SUPABASE_ACCESS_TOKEN` and paste the token
   directly into GitHub. Do not send it through chat.
3. Open repository **Actions → Deploy Supabase submissions → Run workflow**.
   The workflow deploys only the `submissions` function, to project
   `fvylqvrcgtqoqdyenjce`. Wait for a green successful run. It does not run SQL,
   create accounts, set class codes or enable frontend sending.
4. Remove/revoke the deployment token afterward if desired. Another deploy will
   need a valid token again. Anyone who can change/run repository workflows
   should be trusted to use this deployment credential.

CLI alternative, on an administrator's trusted computer with Supabase CLI:

```
supabase login
supabase functions deploy submissions --remote=fvylqvrcgtqoqdyenjce --no-verify-jwt --yes
```

`verify_jwt=false` is intentional: the function implements the existing random
teacher-key and class-code authentication. The publishable key is not a teacher
credential. JWT enforcement must not reject teacher keys before the function sees
them. Table/storage access remains server-only.

## 5. Test, then enable

Tell the assistant when steps 1–4 are complete. The website will then need
`supabase.submissionsEnabled: true` in `rwe-config.js` and its normal frontend
publish. Do not enable before successful health and synthetic submission tests.
Health endpoint: `https://fvylqvrcgtqoqdyenjce.supabase.co/functions/v1/submissions/health`.
Health confirms a configured class code and at least one active teacher, but a
real synthetic text/photo submit is still needed to verify RPC and bucket setup.

Validate teacher authentication, roster, receipt, restart-independent storage,
peer code redaction/feedback, all-teacher access and delete before students use it.
Test uploads from the school's China network; hosted Supabase access has not been
verified from that network. If blocked, do not bypass school network controls.

## Storage and operating limits

Answers/feedback live in Postgres; JPEGs (up to 2.1MB) are in the private bucket,
not inline in database rows. All retrieval is through the authenticated function;
there are no public image URLs. All active teachers can inspect/delete all work.
Peers need both the class code and a random review code; identity is self-reported.
Limits: 2,000 submissions, 500/day UTC, 30 peer reviews/item. Database row locks and
an advisory lock enforce limits across concurrent function instances. No AI calls.
These limits do not guarantee staying within Supabase's free storage/egress quota:
monitor usage and delete old work. Review your project's current free-plan terms.

A timeout can leave an unconfirmed submission or orphan private image. Keep local
work and ask a teacher before resending; an administrator should inspect storage
for objects with no corresponding submission row before manually cleaning them.
Deletion removes the image first, then its database record; retry if interrupted.
Supabase backup/inactivity availability depends on your plan. This feature does
not provide school-account authentication, automatic backups or migrations of
existing disk-based submissions/teacher credentials.

## Enable DeepSeek web search for RWE Genie and IA Buddy

1. Save a DeepSeek key as `DEEPSEEK_API_KEY` in **Edge Functions → Secrets**.
   Live search is a teacher trial. The function checks active teacher keys
   against the existing teacher roster before reserving a search.
2. In **SQL Editor**, run [the search quota migration](migrations/202612110001_rwe_usage.sql).
   Then run [the adjustable daily limit migration](migrations/202612110002_configurable_search_limit.sql).
   It starts RWE Genie and IA Buddy at a shared limit of 30 search attempts
   per calendar day in China. The server reserves a slot before calling DeepSeek.
3. In GitHub Actions, run **Deploy Supabase RWE Genie** on `main`. If your
   `SUPABASE_ACCESS_TOKEN` has expired, replace the repository secret with a
   project-scoped Supabase token that can deploy Edge Functions.
4. Open the [RWE health endpoint](https://fvylqvrcgtqoqdyenjce.supabase.co/functions/v1/rwe/health).
   A ready response checks deployment, configuration and access to the quota table.
   Test **RWE Genie → DeepSeek + web search** and **Explore → IA Buddy** with
   an existing teacher login key. Open the sources to verify the model, key,
   balance and citations. For IA Buddy, also confirm the publication date
   on the original article, since dates shown by the AI can be wrong.

Supabase calls DeepSeek Flash with DeepSeek’s hosted web-search tool. Econ Studio
shows example links only if DeepSeek returns them as citation metadata. RWE Genie
can also show examples without links; these are labelled as unverified AI
suggestions and should be checked independently before use. IA Buddy still
requires article links because its purpose is to find articles. It favours
established news outlets and can show a link from one of those outlets when
DeepSeek omits citation metadata. Such a link is labelled as AI-suggested; the
student must open it to confirm the article exists and check its publication
date. The feature may return fewer than three cases. The browser checks the
health endpoint before making the live option available.
See the [DeepSeek web-tools guide](https://api-docs.deepseek.com/guides/web_tools/).

### Change the daily search allowance

In Supabase **Table Editor → econ_rwe_settings**, edit the row’s `daily_limit`
and save. Use a positive whole number or enter `0` to pause paid searches.
Changes apply to the same day’s count and take effect without redeploying.
This limit is set in Econ Studio. DeepSeek’s API pricing and balance apply
separately.
