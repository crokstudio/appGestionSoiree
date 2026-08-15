import { decryptSensitive, encryptSensitive } from "../../../lib/sensitive-data";
import { cleanText, jsonError, randomToken, requireUser, runtimeEnv, sha256 } from "../../../lib/server";

const templateDefinitions: Record<string, { title: string; icon: string; mode: string }> = {
  cars: { title: "Voitures", icon: "car", mode: "allocation" },
  bring: { title: "À amener", icon: "glass", mode: "contribution" },
  sleep: { title: "Où dormir", icon: "bed", mode: "allocation" },
  poll: { title: "Sondage", icon: "poll", mode: "poll_single" },
};

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const runtime = runtimeEnv();
  const { results } = await runtime.DB.prepare(
    `SELECT e.id, e.title, e.description, e.starts_at AS startsAt, e.ends_at AS endsAt,
            e.place_label AS placeLabel, e.join_policy AS joinPolicy,
            e.address_ciphertext AS addressCiphertext, e.address_iv AS addressIv,
            e.delete_delay_hours AS deleteDelayHours, e.purge_at AS purgeAt,
            em.role, (SELECT COUNT(*) FROM event_members m WHERE m.event_id = e.id AND m.status = 'active') AS participantCount
       FROM events e JOIN event_members em ON em.event_id = e.id
      WHERE em.user_id = ? AND em.status = 'active' AND e.status IN ('active', 'ended')
      ORDER BY e.starts_at ASC`
  ).bind(user.id).all();
  const eventRows = await Promise.all((results as Array<Record<string, unknown> & { id: string; addressCiphertext?: string | null; addressIv?: string | null }>).map(async (event) => {
    let address: string | null = null;
    if (event.addressCiphertext && event.addressIv) {
      try { address = await decryptSensitive(event.addressCiphertext, event.addressIv, event.id, runtime.DATA_ENCRYPTION_KEY); }
      catch { address = null; }
    }
    const safeEvent = { ...event };
    delete safeEvent.addressCiphertext;
    delete safeEvent.addressIv;
    return { ...safeEvent, address };
  }));
  return Response.json({ events: eventRows });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const body = await request.json() as {
    title?: string; description?: string; startsAt?: string | number; endsAt?: string | number;
    timezone?: string; placeLabel?: string; address?: string; joinPolicy?: string;
    deleteDelayHours?: number; templates?: string[];
  };
  const title = cleanText(body.title, 100);
  if (!title) return jsonError("Le nom de la soirée est obligatoire.");
  const startsAt = new Date(body.startsAt ?? "").getTime();
  const endsAt = new Date(body.endsAt ?? "").getTime();
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt) return jsonError("Les dates de début et de fin sont invalides.");
  const delay = Number(body.deleteDelayHours ?? 24);
  if (![0, 24, 48].includes(delay)) return jsonError("Le délai de suppression doit être 0, 24 ou 48 heures.");
  const joinPolicy = body.joinPolicy === "open" ? "open" : "approval";
  const runtime = runtimeEnv();
  const eventId = crypto.randomUUID();
  const financeBookId = crypto.randomUUID();
  const organizerMemberId = crypto.randomUUID();
  const financeParticipantId = crypto.randomUUID();
  const inviteId = crypto.randomUUID();
  const inviteToken = randomToken();
  const tokenHash = await sha256(inviteToken);
  const now = Date.now();
  const encryptedAddress = body.address?.trim()
    ? await encryptSensitive(cleanText(body.address, 300), eventId, runtime.DATA_ENCRYPTION_KEY)
    : null;

  const statements: D1PreparedStatement[] = [
    runtime.DB.prepare("INSERT INTO finance_books (id, source_event_id, event_title_snapshot, currency, status, created_at) VALUES (?, ?, ?, 'EUR', 'open', ?)").bind(financeBookId, eventId, title, now),
    runtime.DB.prepare(
      `INSERT INTO events (id, finance_book_id, creator_user_id, title, description, starts_at, ends_at, timezone,
                           place_label, address_ciphertext, address_iv, join_policy, delete_delay_hours, purge_at, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
    ).bind(eventId, financeBookId, user.id, title, cleanText(body.description, 800), startsAt, endsAt, cleanText(body.timezone || "Europe/Brussels", 60), cleanText(body.placeLabel, 120) || null, encryptedAddress?.ciphertext ?? null, encryptedAddress?.iv ?? null, joinPolicy, delay, endsAt + delay * 3_600_000, now, now),
    runtime.DB.prepare("INSERT INTO event_members (id, event_id, user_id, role, status, requested_at, joined_at, approved_at) VALUES (?, ?, ?, 'organizer', 'active', ?, ?, ?)").bind(organizerMemberId, eventId, user.id, now, now, now),
    runtime.DB.prepare("INSERT INTO finance_participants (id, book_id, user_id, display_name_snapshot, created_at) VALUES (?, ?, ?, ?, ?)").bind(financeParticipantId, financeBookId, user.id, user.name, now),
    runtime.DB.prepare("INSERT INTO event_invites (id, event_id, created_by_member_id, token_hash, use_count, created_at) VALUES (?, ?, ?, ?, 0, ?)").bind(inviteId, eventId, organizerMemberId, tokenHash, now),
  ];

  for (const slug of [...new Set(body.templates ?? [])].slice(0, 8)) {
    const template = templateDefinitions[slug];
    if (!template) continue;
    statements.push(runtime.DB.prepare(
      "INSERT INTO event_modules (id, event_id, created_by_member_id, template_slug, title, description, icon, mode, config_json, status, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, '', ?, ?, '{}', 'open', ?, ?, ?)"
    ).bind(crypto.randomUUID(), eventId, organizerMemberId, slug, template.title, template.icon, template.mode, statements.length, now, now));
  }

  await runtime.DB.batch(statements);
  const origin = new URL(request.url).origin;
  return Response.json({ event: { id: eventId, title, startsAt, endsAt }, inviteUrl: `${origin}/?join=${inviteToken}` }, { status: 201 });
}
