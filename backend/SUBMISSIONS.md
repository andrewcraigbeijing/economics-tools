# Submit to teacher and the teacher inbox

The student button is available in writing/evaluation, vocabulary and diagram-identification flashcards, diagram drawing and the diagram photo checker. A click opens a form; only an explicit send transmits the current response/image to the teacher's server. Local drafts/drawings are retained. This feature does not call an AI provider and needs no AI API key.

## Server configuration

This implementation uses the **China-hostable Node server** (`backend/china-server.mjs`), with one process and persistent private disk. GitHub Pages cannot store submissions. The Worker backend does not implement this disk-based service.

Add these values in your hosting provider's secure process/secret settings, not frontend files, GitHub or chat:

- `PUBLIC_ORIGIN`: your backend/website HTTPS origin, for example `https://study.example.cn`.
- `SUBMISSIONS_DATA_DIR`: an absolute private persistent directory, for example `/var/lib/econ-studio/submissions`, outside the public checkout. The server process must be able to write to it. Use persistent disk, not a temporary Cloud workspace.
- `STUDENT_CLASS_CODE`: a separate randomly chosen class submission code, at least 8 characters (a longer random code is recommended). Share this with students.
- `TEACHER_ACCESS_KEY`: a private random access key of at least 24 characters, different from the class code. Do not share it with students. It is the password-like key used to open the inbox, not a paid API key.
- `SUBMISSION_ALLOWED_ORIGINS`: when keeping the existing GitHub Pages link, include `https://andrewcraigbeijing.github.io`. Origins have no path or trailing slash. This is in addition to `PUBLIC_ORIGIN`.

Restart the Node server after setting configuration or deploying code. Use HTTPS via the reverse proxy described in `DIAGRAM-CHECKER.md`. The default listening address remains loopback. No real credentials, remote host or deployed collection service were supplied during implementation.

When all settings are present, the Node server's dynamic `/rwe-config.js` supplies its public `submissionsApiUrl` automatically to the self-hosted frontend. To keep using the existing GitHub Pages website, also set **only the public URL** in the tracked `rwe-config.js`:

```js
submissionsApiUrl: 'https://your-backend.example.cn/api/submissions'
```

Deploy that frontend update. The class code and teacher access key never belong in this public configuration. Until a URL is configured, the button is visible but the form says **not connected yet**, disables sending, and never claims the work was submitted. A successful send is shown only after an HTTP 201 receipt with a server-generated ID.

## Teacher workflow

1. Open the same website with `#teacher` at the end, or choose **Teacher inbox** in the navigation.
2. Enter the `TEACHER_ACCESS_KEY` configured on your server.
3. Filter by student, class, assignment or topic and open a response. Drawings/photos are displayed beside any notes.
4. Download a response as JSON (including its embedded image) for your records, or delete the inbox copy. Deletion does not remove the student's own browser copy.
5. Sign out when done. The teacher key stays in page memory, not browser storage, and is cleared on sign-out/navigation away. Times are displayed in China time.

Students enter their name/code, class, assignment and class submission code each time. Identity labels are self-reported; this is a single-teacher inbox with a shared class code, not a verified school-account system. Students cannot list, read or delete submissions using that code. Only the teacher access key authorises inbox access.

## Storage and limits

Submissions are individual JSON files written atomically with owner-only permissions; their image is embedded JPEG data. They are outside the static public-file allowlist. Credentials are not stored with the work. There is no automatic email, AI analysis, cloud backup, cross-school account management or LMS integration.

The default maximum inbox size is 2,000 items (`SUBMISSIONS_MAX_ITEMS`, code cap 5,000) and 500 accepted submissions per UTC day. These limits are independent of paid AI quotas. Written responses are limited to 20,000 characters; images use the existing JPEG validation and size limits. The app does not automatically expire work: use teacher download/delete and the host's backup/disk controls. The implementation is for one server process; multiple replicas need a shared transactional storage service. Avoid concurrent manual changes to the submission directory while the server is running.

A network timeout means receipt is uncertain; the student is told to ask the teacher before resending. A shared class code is not strong individual authentication; protect the teacher key and rotate the class code if it is misused. The server reports disk/configuration failures without claiming success. Student work is not sent to Qwen, DeepSeek or Tavily by this feature.

## Validation

```sh
node tests/submissions.test.mjs
node tests/submissions-browser.cjs
```

The browser test expects a local Node server on loopback port 3080 with `PUBLIC_ORIGIN=https://school.example`, test credentials matching the synthetic constants in the test, and an isolated temporary submission directory. It uses a local reverse-proxy fixture rather than contacting a real remote service. Tests verify wrong-code/teacher-auth rejection, durable save and restart, private read/delete, actual text and photo submission, receipt confirmation, escaped student input, download/sign-out/deletion, mobile layout and the unconfigured public-site state. Never use the synthetic test keys for production.
