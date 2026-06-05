# NoteVault — Synology NAS Deployment Guide

## Prerequisites

- DSM 7.2 or later
- **Container Manager** package installed (Package Center → Utilities)
- SSH access enabled (Control Panel → Terminal & SNMP → Enable SSH service)
- At least 1 GB free RAM and 2 GB free disk space on `/volume1`

---

## Section 1 — First-Time Setup

### 1. SSH into the NAS

```bash
ssh admin@<nas-ip>
```

### 2. Create the persistent storage directory

```bash
mkdir -p /volume1/docker/notevault/storage
```

### 3. Copy the project files to the NAS

Choose one of:

- **SMB share**: drag the project folder into a shared folder via Finder / Explorer
- **scp**: `scp -r ./notevault admin@<nas-ip>:/volume1/docker/notevault/`
- **Synology Drive**: sync via the Drive client

Then `cd` into the project root:

```bash
cd /volume1/docker/notevault
```

### 4. Generate a JWT secret

```bash
sh scripts/generate-secret.sh
```

This appends a cryptographically random `JWT_SECRET` to `.env`. Verify it was created:

```bash
cat .env
```

### 5. Build and start the container

```bash
docker-compose -f docker-compose.nas.yml up -d --build
```

The first build downloads the Node.js base image and compiles both workspaces — this may take a few minutes.

### 6. Retrieve the first-run setup token

```bash
docker logs notevault
```

Look for output like:

```
============================================================
 NoteVault — FIRST RUN DETECTED
 Open the app and complete setup using this token:

  SETUP TOKEN: <your-token-here>

============================================================
```

Copy the token — you will need it in the next step.

### 7. Open the app and complete setup

Navigate to `http://<nas-ip>:3000` in a browser. You will be redirected to the setup page. Enter:

- The **setup token** from the server logs
- Your desired **admin username**
- Your **display name**
- A strong **password** (minimum 8 characters)

Click **Create admin account**. Setup is now complete and the token is permanently invalidated.

---

## Section 2 — Managing Users (Admin)

After logging in as the admin user, additional accounts can be created via the API:

```bash
# Create a new user (replace values as needed)
curl -s -X POST http://<nas-ip>:3000/api/admin/users \
  -H "Content-Type: application/json" \
  -b "token=<your-jwt-token>" \
  -d '{"username":"alice","displayName":"Alice","password":"s3cure-p@ss"}'
```

The JWT token can be obtained by logging in:

```bash
curl -s -c cookies.txt -X POST http://<nas-ip>:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"your-password"}'
```

Each user's notebooks and images are stored separately and are never accessible to other users.

---

## Section 3 — Auto-Start on NAS Reboot

The `restart: unless-stopped` policy in `docker-compose.nas.yml` ensures the container restarts automatically after a NAS reboot or Docker daemon restart.

To verify in the GUI: **Container Manager → Containers → notevault** — the Auto-restart badge should be shown as enabled.

---

## Section 4 — Updates

```bash
cd /volume1/docker/notevault

# Pull latest code (or copy updated files via SMB/scp)
git pull

# Rebuild and restart (zero downtime approach: build first, then restart)
docker-compose -f docker-compose.nas.yml up -d --build
```

User data in `/volume1/docker/notevault/storage` is mounted as a volume and is **never touched** by image rebuilds or container restarts.

---

## Section 5 — Accessing from Outside Your Home Network (Optional)

### Option A — Synology QuickConnect (easiest)

1. Enable QuickConnect in DSM: **Control Panel → External Access → QuickConnect**
2. Use the Synology reverse proxy to forward requests to port 3000
3. Access via `https://<your-quickconnect-id>.quickconnect.to`

### Option B — Port Forwarding

1. Log in to your router's admin panel
2. Add a port forwarding rule: external port **3000** → internal IP `<nas-ip>` port **3000**
3. Access via `http://<your-public-ip>:3000`

> Note: Without HTTPS, credentials are sent in plaintext over the internet. Use a reverse proxy with TLS (nginx + Certbot, Caddy, or Synology's built-in certificate) for public-facing deployments.

### Option C — Tailscale VPN (recommended for security)

1. Install the **Tailscale** package from Synology Package Center
2. Install Tailscale on your devices
3. Access NoteVault at `http://<nas-tailscale-ip>:3000` from any device on your Tailscale network — no port forwarding or public exposure needed

---

## Section 6 — Troubleshooting

| Problem | Solution |
|---|---|
| Container won't start | `docker logs notevault` to see the error |
| JWT_SECRET warning on startup | Run `sh scripts/generate-secret.sh` to generate a secret |
| "Setup already complete" on `/setup` | Setup was already done — go to `/login` instead |
| Login returns 429 Too Many Requests | Wait 15 minutes (rate limit: 10 attempts / 15 min per IP) |
| Images not loading | Verify the volume mount path matches `/volume1/docker/notevault/storage` |
| Port 3000 already in use | Change the host port in `docker-compose.nas.yml`: `"3001:3000"` |

---

## Section 7 — Security Notes

- Passwords are hashed with **bcrypt (12 rounds)** and never stored in plaintext
- JWTs are sent as `HttpOnly; SameSite=Strict` cookies — not accessible to JavaScript
- Login is rate-limited to **10 attempts per 15 minutes per IP**
- All notebook and image routes require a valid JWT
- Path traversal attacks are prevented in `fileService.ts` — each user's data is sandboxed under `storage/users/<userId>/`
- The setup route (`POST /api/auth/setup`) is permanently disabled after the first admin account is created
- Security headers are applied via **Helmet.js**
