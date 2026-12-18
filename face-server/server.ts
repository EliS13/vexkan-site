/**
 * The home face server: face templates kept on one computer in the house,
 * shared with every device on the home wifi and with nothing beyond it.
 *
 * Why it exists. Templates used to live only in the iPad's own storage, so a
 * student who brought a laptop could not sign in with their face — that
 * laptop had never seen anybody enroll. Putting templates in the club's cloud
 * database would fix that, but it would also put children's biometric data
 * somewhere off the premises. This keeps it in the house: the file sits on a
 * home computer, and the server answers only addresses on the home network.
 *
 * What travels. A device sends the descriptor its own camera just produced
 * and the roster it already has, and gets back who that is. Nobody's stored
 * template is ever sent out — a visitor's laptop never holds a copy of
 * anybody's face, which it would if devices downloaded the set to match
 * locally.
 *
 * Run it with Node 22.18+ (TypeScript runs directly, nothing to build):
 *
 *   FACE_SERVER_PASSCODE=… node face-server/server.ts
 *
 * See face-server/README.md for the certificate, which browsers need before an
 * https page like signin.vexkan.ca is allowed to talk to it.
 */
import { createServer as createHttp, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createHttps } from "node:https";
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { timingSafeEqual } from "node:crypto";
import {
  match, verify, save, importEntries, recover,
  isDescriptor, isPerson, MAX_ANGLES,
  type Stored, type Person, type PhotoFace,
} from "./store.ts";
import { isPrivateAddress } from "./lan.ts";

const PORT = Number(process.env.FACE_PORT ?? 8443);
const DATA_FILE = resolve(process.env.FACE_DATA ?? new URL("./data/faces.json", import.meta.url).pathname);
const PASSCODE = process.env.FACE_SERVER_PASSCODE ?? "";
/** The sites allowed to call this from a browser. Anything else gets no CORS headers. */
const ORIGINS = new Set(
  (process.env.FACE_ALLOWED_ORIGINS ?? "https://signin.vexkan.ca,https://vexkan.ca,https://www.vexkan.ca")
    .split(",").map((s) => s.trim()).filter(Boolean),
);
const MAX_BODY = 2 * 1024 * 1024;
const MAX_MEMBERS = 2000;
const MAX_FACES_PER_PHOTO = 40;

/* ---------------------------------------------------------------- storage */

function load(): Stored {
  if (!existsSync(DATA_FILE)) return {};
  try {
    return JSON.parse(readFileSync(DATA_FILE, "utf8")) as Stored;
  } catch (err) {
    /*
     * Refuse to start rather than carry on with an empty store: the next
     * enrollment would write that empty store back over the real file.
     */
    console.error(`Cannot read ${DATA_FILE}. Fix or move it, then start again.`, err);
    process.exit(1);
  }
}

let store: Stored = load();

/** Write-then-rename, so a power cut mid-save leaves the old file, never half a new one. */
function persist(next: Stored): void {
  store = next;
  mkdirSync(dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(store), { mode: 0o600 });
  renameSync(tmp, DATA_FILE);
}

/* ---------------------------------------------------------------- gates */

function passcodeOk(candidate: unknown): boolean {
  if (!PASSCODE || typeof candidate !== "string" || candidate.length === 0) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(PASSCODE);
  return a.length === b.length && timingSafeEqual(a, b);
}

/* ---------------------------------------------------------------- http */

function cors(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin;
  if (origin && ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, "That request is too large.");
    chunks.push(chunk as Buffer);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch { /* falls through */ }
  throw new HttpError(400, "Expected a JSON object.");
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function members(body: Record<string, unknown>): Person[] {
  const list = body.members;
  if (!Array.isArray(list) || list.length > MAX_MEMBERS || !list.every(isPerson)) {
    throw new HttpError(400, "Expected the roster as members: [{ id, firstName, lastName }].");
  }
  return list;
}

function requirePasscode(body: Record<string, unknown>): void {
  if (!PASSCODE) throw new HttpError(503, "FACE_SERVER_PASSCODE is not set on the face server, so it cannot save faces.");
  if (!passcodeOk(body.passcode)) throw new HttpError(401, "That passcode is not right.");
}

/* ---------------------------------------------------------------- routes */

type Handler = (body: Record<string, unknown>) => unknown;

const routes: Record<string, Handler> = {
  /** Who is enrolled, and who each face in a photo is. */
  "/match": (body) => {
    const roster = members(body);
    const descriptors = body.descriptors ?? [];
    if (!Array.isArray(descriptors) || descriptors.length > MAX_FACES_PER_PHOTO || !descriptors.every(isDescriptor)) {
      throw new HttpError(400, "Expected descriptors: number[128][].");
    }
    const out = match(store, roster, descriptors);
    if (out.changed) persist(out.next);
    return out.reply;
  },

  /** How close one face is to one claimed member. A null descriptor only asks whether they are enrolled. */
  "/verify": (body) => {
    const roster = members(body);
    if (typeof body.memberId !== "string") throw new HttpError(400, "Expected memberId.");
    const descriptor = body.descriptor ?? null;
    if (descriptor !== null && !isDescriptor(descriptor)) throw new HttpError(400, "Expected descriptor: number[128].");
    const out = verify(store, roster, body.memberId, descriptor);
    if (out.changed) persist(out.next);
    return out.reply;
  },

  /** Enrollment, from sign-up or the admin screen's add-photo. Organizer only. */
  "/save": (body) => {
    requirePasscode(body);
    if (!isPerson(body.member)) throw new HttpError(400, "Expected member: { id, firstName, lastName }.");
    const descriptors = body.descriptors;
    if (!Array.isArray(descriptors) || descriptors.length === 0 || descriptors.length > MAX_ANGLES || !descriptors.every(isDescriptor)) {
      throw new HttpError(400, "Expected between 1 and 10 descriptors.");
    }
    persist(save(store, body.member, descriptors));
    return { saved: true };
  },

  /** A device copying up the templates it kept on its own. Organizer only. */
  "/import": (body) => {
    requirePasscode(body);
    const entries = body.entries;
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) throw new HttpError(400, "Expected entries.");
    const out = importEntries(store, entries as Record<string, unknown>);
    if (out.added > 0) persist(out.next);
    return { added: out.added, skipped: out.skipped, total: Object.keys(store).length };
  },

  /**
   * Faces read from members' sign-up photos. Organizer only, because the
   * descriptors are computed by the device sending them: without the gate,
   * anybody on the wifi could seed a stranger's tile with their own face.
   */
  "/recover": (body) => {
    requirePasscode(body);
    const roster = members(body);
    const photos = body.photos;
    if (
      !Array.isArray(photos) || photos.length > MAX_MEMBERS ||
      !photos.every((p) => p && typeof p.memberId === "string" && isDescriptor(p.descriptor))
    ) {
      throw new HttpError(400, "Expected photos: [{ memberId, descriptor }].");
    }
    const out = recover(store, roster, photos as PhotoFace[]);
    if (out.reclaimed + out.seeded > 0) persist(out.next);
    return { reclaimed: out.reclaimed, seeded: out.seeded };
  },
};

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!isPrivateAddress(req.socket.remoteAddress)) {
    req.socket.destroy();
    return;
  }
  cors(req, res);
  const path = new URL(req.url ?? "/", "http://local").pathname;

  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET, POST");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    /*
     * Chrome asks before a public site may call into the local network, and
     * only goes ahead if the local server says yes here.
     */
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Access-Control-Max-Age", "600");
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (req.method === "GET" && path === "/health") {
      send(res, 200, { ok: true, enrolled: Object.keys(store).length, canSave: PASSCODE.length > 0 });
      return;
    }
    const route = routes[path];
    if (req.method !== "POST" || !route) throw new HttpError(404, "Not found.");
    send(res, 200, route(await readJson(req)));
  } catch (err) {
    if (err instanceof HttpError) send(res, err.status, { error: err.message });
    else {
      console.error(err);
      send(res, 500, { error: "The face server hit an error." });
    }
  }
}

function start(): void {
  const cert = process.env.FACE_TLS_CERT;
  const key = process.env.FACE_TLS_KEY;
  const server =
    cert && key
      ? createHttps({ cert: readFileSync(cert), key: readFileSync(key) }, handle)
      : createHttp(handle);
  server.listen(PORT, () => {
    const scheme = cert && key ? "https" : "http";
    console.log(`Face server on ${scheme}://0.0.0.0:${PORT} — ${Object.keys(store).length} members enrolled, data in ${DATA_FILE}`);
    if (scheme === "http") {
      console.log("No certificate set (FACE_TLS_CERT / FACE_TLS_KEY), so only http://localhost pages can call this.");
    }
    if (!PASSCODE) console.log("FACE_SERVER_PASSCODE is not set: faces can be matched but not saved.");
  });
}

start();
