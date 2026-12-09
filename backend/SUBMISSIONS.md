# Submit to teacher and the teacher inbox

The student button is available in writing/evaluation, vocabulary and diagram-identification flashcards, diagram drawing and the diagram photo checker. A click opens a form; only an explicit send transmits the current response/image to the teacher's server. Local drafts/drawings are retained. This feature does not call an AI provider and needs no AI API key.

## Server configuration

This implementation uses the **China-hostable Node server** (`backend/china-server.mjs`), with one process and persistent private disk. GitHub Pages cannot store submissions. The Worker backend does not implement this disk-based service.

Add these values in your hosting provider's secure process/secret settings, not frontend files, GitHub or chat:

- `PUBLIC_ORIGIN`: your backend/website HTTPS origin, for example `https://study.example.cn`.
- `SUBMISSIONS_DATA_DIR`: an absolute private persistent directory, for example `/var/lib/econ-studio/submissions`, outside the public checkout. The server process must be able to write to it. Use persistent disk, not a temporary Cloud workspace.
- `STUDENT_CLASS_CODE`: a separate randomly chosen class submission code, at least 8 characters (a longer random code is recommended). Share this with students.
- `TEACHER_REGISTRY_FILE`: an absolute private path to `teachers.json`, created by the account setup command below. Each teacher has a separate login key; the registry stores only key hashes.
- Optional `TEACHER_ACCESS_KEY`: the legacy single-teacher key, or a separate site-owner fallback when a named registry is configured. It must be private, at least 24 characters and different from the class code. New staff should receive individual keys instead of sharing it.
- `SUBMISSION_ALLOWED_ORIGINS`: when keeping the existing GitHub Pages link, include `https://andrewcraigbeijing.github.io`. Origins have no path or trailing slash. This is in addition to `PUBLIC_ORIGIN`.

Restart the Node server after setting configuration or deploying code. Use HTTPS via the reverse proxy described in `DIAGRAM-CHECKER.md`. The default listening address remains loopback. No real teacher roster, remote host or deployed collection service was supplied during implementation. Tests use temporary synthetic teacher accounts.

When all settings are present, the Node server's dynamic `/rwe-config.js` supplies its public `submissionsApiUrl` automatically to the self-hosted frontend. To keep using the existing GitHub Pages website, also set **only the public URL** in the tracked `rwe-config.js`:

```js
submissionsApiUrl: 'https://your-backend.example.cn/api/submissions'
```

Deploy that frontend update. The class code, teacher registry and raw teacher login keys never belong in this public configuration. Until a URL is configured, the button is visible but the form says **not connected yet**, disables sending, and never claims the work was submitted. A successful send is shown only after an HTTP 201 receipt with a server-generated ID.

## Teacher workflow

1. Open the same website with `#teacher` at the end, or choose **Teacher inbox** in the navigation.
2. Enter your individual teacher login key from your private handout. The server identifies your teacher name.
3. The default view is **Sent to me**. Switch to **All submissions**, a named teacher, or **Unassigned / older work**; also search by student, class, assignment or topic. Every active teacher can read/download/delete all submissions, regardless of selected recipient. Drawings/photos are displayed beside any notes.
4. Download a response as JSON (including its embedded image) for your records, or delete the inbox copy. Deletion does not remove the student's own browser copy.
5. Sign out when done. The teacher key stays in page memory, not browser storage, and is cleared on sign-out/navigation away. Times are displayed in China time.

Students enter their name/code, class, assignment and class code, then press **Load teachers** and choose from the server-provided teacher list. The backend validates the selected active teacher and saves both the stable teacher ID and a display-name snapshot. Identity labels are self-reported; this is not a verified school-account system. Students can load teacher names/IDs with the class code, but cannot list, read or delete teacher-only submissions. The interface clearly tells students that **all authorised teachers can access their work**; recipient selection organises the inbox, not access permissions. Older submissions with no recipient remain under All/Unassigned.


## Create, share and revoke individual teacher keys

Run the setup command on your trusted server or private workstation, outside the public checkout. Supply the real display names students should see. For example (replace the illustrative names and private directory):

```sh
node scripts/manage-teachers.mjs --directory /var/lib/econ-studio/teacher-accounts \
  --add "Ms Chen" --add "Mr Wang"
```

It creates `teachers.json` with stable IDs and SHA-256 hashes of cryptographically random login keys. Raw keys are written only to owner-readable files in `private-keys/`; they are not printed. It refuses to generate credentials inside the repository. Set `TEACHER_REGISTRY_FILE` to this registry path and restart the Node server. Keep the whole directory private and back it up securely; it is not a website asset.

Give **each teacher only their own handout/key**, plus the website's `#teacher` link, through a private channel. Do not post keys in chat, GitHub, public pages or student channels. Share the class submission code with students separately. Teachers do not need each other's login keys to view all submissions.

To add a teacher, rerun with another `--add "Display Name"`. Existing IDs/keys are preserved and duplicate names are rejected. To replace a lost/compromised key or disable a teacher, use the ID in the registry/handout:

```sh
node scripts/manage-teachers.mjs --directory /var/lib/econ-studio/teacher-accounts --rotate TEACHER_ID
node scripts/manage-teachers.mjs --directory /var/lib/econ-studio/teacher-accounts --disable TEACHER_ID
```

Restart the server after each registry change; rotation keeps the same ID and filing history, while invalidating the prior key. Disabled teachers disappear from the student picker and cannot log in; their old submissions remain accessible to active teachers. Only one administrator should update the registry at a time. This is server-side account provisioning, not a public teacher self-registration form.

A previous deployment using only `TEACHER_ACCESS_KEY` still works as a single-teacher setup; its default display name is Teacher (`TEACHER_DISPLAY_NAME` can change that). Single-teacher API clients may omit the recipient for compatibility. With multiple active accounts, a selected teacher is required.

## Storage and limits

Submissions are individual JSON files written atomically with owner-only permissions; their image is embedded JPEG data. They are outside the static public-file allowlist. Credentials are not stored with the work. There is no automatic email, AI analysis, cloud backup, cross-school account management or LMS integration.

The default maximum inbox size is 2,000 items (`SUBMISSIONS_MAX_ITEMS`, code cap 5,000) and 500 accepted submissions per UTC day. These limits are independent of paid AI quotas. Written responses are limited to 20,000 characters; images use the existing JPEG validation and size limits. The app does not automatically expire work: use teacher download/delete and the host's backup/disk controls. The implementation is for one server process; multiple replicas need a shared transactional storage service. Avoid concurrent manual changes to the submission directory while the server is running.

A network timeout means receipt is uncertain; the student is told to ask the teacher before resending. A shared class code is not strong individual authentication; protect the teacher key and rotate the class code if it is misused. The server reports disk/configuration failures without claiming success. Student work is not sent to Qwen, DeepSeek or Tavily by this feature.

## Validation

```sh
node tests/submissions.test.mjs
node tests/teacher-accounts.test.mjs
node tests/submissions-browser.cjs
node tests/multiteacher-browser.cjs
```

The browser test expects a local Node server on loopback port 3080 with `PUBLIC_ORIGIN=https://school.example`, test credentials matching the synthetic constants in the test, and an isolated temporary submission directory. It uses a local reverse-proxy fixture rather than contacting a real remote service. Tests verify wrong-code/teacher-auth rejection, durable save and restart, private read/delete, actual text and photo submission, receipt confirmation, escaped student input, download/sign-out/deletion, mobile layout and the unconfigured public-site state. Never use the synthetic test keys for production.

Multi-teacher tests generate disposable random keys, confirm neither stdout nor the registry contains raw keys, and verify student selection, personalised defaults, all-teacher read access, recipient snapshots, rotation/revocation and legacy compatibility. No real teacher login keys have been published or activated by a frontend push.


## Peer assessment

The same activity controls also offer **Submit to peers**. Students supply their name/code, class, assignment and class code; no teacher selection is needed. An HTTP 201 receipt returns a random 128-bit review code. Students must copy/keep it and share it privately with classmates; the website does not automatically distribute codes or assign reviewers.

Open **Peer assessment** (`#peers`), enter the class submission code and review code, and read the response or drawing. The response author uses the same process to read feedback. Reviewers submit three required fields: a strength with evidence, a correction/improvement with reasoning, and a specific next step. Feedback is anonymous, limited to 2,000 characters per field and 30 reviews per response. Refresh the response to see new feedback.

Peer endpoints require both codes and never list work or disclose stored student/class names, teacher identifiers or the private submission ID. Names embedded by students in answers/photos are still visible, so the sharing form asks students to remove them. Anyone holding both codes can view the shared response and add feedback: there are no verified student accounts, reviewer assignments, self-review prevention or reviewer identity guarantees. Codes are not placed in public URLs or persisted in browser storage.

Peer work and feedback use the existing private persistent submission storage and atomic write queue. Teachers choose **Peer assessment** or **All submissions** in their inbox to read/download/delete it, including all feedback. Deletion also disables its review code. The peer feature needs the same deployed Node backend and public submissions URL; it needs no AI API key and remains explicitly unavailable when the backend is not connected.

Validation: `node tests/peers.test.mjs` checks code access, redacted responses, restart persistence, feedback validation, teacher access and deletion. `node tests/peers-browser.cjs` starts an isolated local server and tests the full student/teacher browser flow with synthetic data.
