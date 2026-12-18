# Home face server

Keeps the club's face templates on one computer at home, shared with every
device on the home wifi (Kangaroo) and with nothing outside it. With it running,
somebody who brings a laptop can sign in with their face at signin.vexkan.ca,
the same way they would on the kiosk iPad.

- **Faces stay in the house.** Templates live in `face-server/data/faces.json`
  on the home computer, never in the cloud database. That folder is gitignored.
- **Guests' devices never get a copy.** A laptop sends only what its own camera
  just saw and gets back a name. It never downloads anybody's stored face.
- **Home network only.** Off the home wifi the address goes nowhere. The server
  also refuses any connection that doesn't come from a home-network address.
- **Saving needs the organizer passcode.** Enrolling and copying faces up both
  ask for it. Matching doesn't.
- **If the server is off,** the kiosk falls back to the faces each device saved
  itself, which is how it worked before this server existed.

## One-time setup

### 1. Choose the computer

It has to be on and awake whenever the club meets, so a laptop that leaves the
house is a poor fit. An old Mac, a mini PC or a Raspberry Pi all work. It needs
Node 22.18 or newer.

In the Kangaroo router's settings, **reserve a fixed address** for that
computer (look for "DHCP reservation"), so the address in step 2 stays put.

### 2. Give it a name (GoDaddy DNS)

Browsers only let an `https` page like signin.vexkan.ca talk to another
`https` address, so the server needs a real name and certificate. In GoDaddy →
vexkan.ca → DNS, add:

| Type | Name    | Value                                   |
| ---- | ------- | --------------------------------------- |
| A    | `faces` | the computer's home address, e.g. `10.0.0.69` |

This publishes only a private home address that nobody outside can reach.
Some routers refuse to look up public names that point at private addresses
(called "DNS rebinding protection"). If `faces.vexkan.ca` won't resolve at
home, allow it in the router's settings.

### 3. Get a certificate (free, Let's Encrypt)

On the home computer, with [certbot](https://certbot.eff.org) installed:

```bash
certbot certonly --manual --preferred-challenges dns -d faces.vexkan.ca \
  --config-dir ~/letsencrypt --work-dir ~/letsencrypt/work --logs-dir ~/letsencrypt/logs
```

It will ask you to add a TXT record named `_acme-challenge.faces` in GoDaddy.
Add it, wait a minute, then press Enter. The certificate lasts 90 days. Run
the same command again before it expires (set a calendar reminder).

### 4. Start it

```bash
cd face-server
FACE_SERVER_PASSCODE='<same as KIOSK_ADMIN_PASSCODE>' \
FACE_TLS_CERT=~/letsencrypt/live/faces.vexkan.ca/fullchain.pem \
FACE_TLS_KEY=~/letsencrypt/live/faces.vexkan.ca/privkey.pem \
npm start
```

It listens on port 8443. Check it from any device on the home wifi:
https://faces.vexkan.ca:8443/health should show `{"ok":true,...}`.

### 5. Point the site at it

In Vercel → Settings → Environment Variables (Production), add
`NEXT_PUBLIC_FACE_SERVER_URL` = `https://faces.vexkan.ca:8443`, then redeploy.
The value is built into the page, so it only takes effect after a deploy.

### 6. Move the iPad's existing faces up

On the kiosk iPad, open Admin. The **Home face server** panel should say
*Connected*. Press **Copy this device's N faces to the server**. It never
overwrites a face the server already has, so pressing it twice is harmless.

## On a laptop

Chrome asks once whether signin.vexkan.ca may "access devices on your local
network". Choose **Allow**, or face sign-in falls back to that laptop's own
(empty) storage.

## Settings

| Variable               | Default                         | Meaning |
| ---------------------- | ------------------------------- | ------- |
| `FACE_SERVER_PASSCODE` | *(none: saving disabled)*       | Needed to enroll, copy up, or repair faces. |
| `FACE_TLS_CERT` / `FACE_TLS_KEY` | *(none: plain http)*  | Certificate files. Without them only `http://localhost` pages can call it. |
| `FACE_PORT`            | `8443`                          | Port to listen on. |
| `FACE_DATA`            | `face-server/data/faces.json`   | Where templates are kept. |
| `FACE_ALLOWED_ORIGINS` | the vexkan.ca sign-in addresses | Sites allowed to call it from a browser. |

**Deleting everyone's faces:** stop the server and delete `data/faces.json`.
