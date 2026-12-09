# Backend deployment handoff

Status: configuration prepared; **not deployed**. No hosting account, host address, SSH access or configured cloud identity was available to this task. A temporary Codex process or GitHub Pages is not a permanent private submission backend.

## What is needed

- An Alibaba Cloud server (e.g. ECS) or another China-accessible Linux server with persistent disk.
- A domain/HTTPS certificate and the hosting provider's mainland public-domain/ICP备案 requirements when applicable.
- Secure administrative access to that server. Do not paste passwords, API secrets or SSH private keys in chat.
- Node 24 installed at `/usr/bin/node` (adjust the service's ExecStart if your supported Node installation is elsewhere), Nginx and a persistent-data backup policy.

## Install once a server exists

The examples below are for a server administrator and require actual host access. They have not been executed on a remote host.

1. Install the application from this repository at `/opt/econ-studio/app`. Create a dedicated `econ-studio` system user/group. Keep the application code read-only to that user.
2. Create `/var/lib/econ-studio` owned by `econ-studio`, with mode 700. Put the existing **hashed teacher registry** at `/var/lib/econ-studio/teacher-accounts/teachers.json`, mode 600, readable by the service user. Keep raw teacher handouts with the administrator, not the web server.
3. Copy `server.env.example` to `/etc/econ-studio/server.env`. Replace the example public origin and the placeholder class code with the code already issued in the private account bundle. Set mode 600, owned by root. Do not generate replacement teacher keys or a different class code silently.
4. Install `econ-studio.service` in `/etc/systemd/system/`. Review the paths, then run `systemctl daemon-reload` and `systemctl enable --now econ-studio`. The backend listens on loopback only.
5. Adapt `nginx.conf.example` to the real domain and installed TLS certificate. Run `nginx -t` before applying it. Expose only the intended HTTPS/HTTP ports; keep 3080 private.
6. The self-hosted website gets its endpoint URLs from the backend automatically. To retain the existing GitHub Pages link, set only the **public** `submissionsApiUrl` in `rwe-config.js` to `https://YOUR_DOMAIN/api/submissions`, then publish that frontend change. The allowed origin is already included in the environment example.

Submitting work and teacher login require no paid AI API key. Qwen photo checking and DeepSeek/Tavily RWE search remain separate optional features needing their own secure credentials.

## Verify before calling it live

- HTTPS responds with a valid certificate and serves the website without exposing `/backend/`, `/.git/`, raw handouts or submission files.
- The class code retrieves Teacher 1 through Teacher 10, with no key hashes/raw keys in the response.
- One synthetic response addressed to Teacher 1 receives a persisted receipt. Teacher 1 sees it under Sent to me; Teacher 2 can see/open it under All submissions.
- Restart the service and confirm the synthetic response remains; remove it after testing.
- Confirm the existing GitHub Pages site can submit through the configured public URL if that site is retained.
- Test from inside mainland China; local tests and a mainland provider choice are not evidence of regional connectivity.

Do not place raw teacher keys, class codes, student responses or private environment files in this repository. The service file runs non-root and permits writes only in its private persistent data directory.
