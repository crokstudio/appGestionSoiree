import { jsonError, requireEventMember, runtimeEnv } from "../../../../../lib/server";

type Context = { params: Promise<{ eventId: string }> };
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

export async function GET(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  const { results } = await runtimeEnv().DB.prepare(
    `SELECT ep.id, ep.asset_id AS assetId, ep.created_at AS createdAt,
            ma.mime_type AS mimeType, ma.size_bytes AS sizeBytes, u.name AS uploaderName
       FROM event_photos ep JOIN media_assets ma ON ma.id = ep.asset_id
       JOIN event_members em ON em.id = ep.uploader_member_id JOIN user u ON u.id = em.user_id
      WHERE ep.event_id = ? AND ma.status = 'ready' ORDER BY ep.created_at DESC LIMIT 100`
  ).bind(eventId).all();
  return Response.json({ photos: results.map((photo) => ({ ...photo, url: `/api/media/${(photo as { assetId: string }).assetId}` })) });
}

export async function POST(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (Date.now() >= member.endsAt) return jsonError("La galerie est maintenant fermée.", 409);
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Aucun fichier reçu.");
  if (!allowedTypes.has(file.type)) return jsonError("Format non pris en charge. Utilise JPG, PNG, WebP ou HEIC.");
  if (file.size <= 0 || file.size > 12 * 1024 * 1024) return jsonError("La photo doit peser moins de 12 Mo.");
  const runtime = runtimeEnv();
  const assetId = crypto.randomUUID();
  const photoId = crypto.randomUUID();
  const extension = file.type.split("/")[1]?.replace("jpeg", "jpg") || "bin";
  const key = `events/${eventId}/photos/${assetId}.${extension}`;
  const now = Date.now();

  await runtime.MEDIA.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type, cacheControl: "private, max-age=3600" },
    customMetadata: { owner: member.id, event: eventId },
  });
  try {
    await runtime.DB.batch([
      runtime.DB.prepare("INSERT INTO media_assets (id, owner_user_id, purpose, r2_key, mime_type, size_bytes, status, created_at, delete_after) VALUES (?, ?, 'event_photo', ?, ?, ?, 'ready', ?, ?)").bind(assetId, member.id, key, file.type, file.size, now, member.endsAt + 48 * 3_600_000),
      runtime.DB.prepare("INSERT INTO event_photos (id, event_id, asset_id, uploader_member_id, created_at) VALUES (?, ?, ?, ?, ?)").bind(photoId, eventId, assetId, member.memberId, now),
    ]);
  } catch (error) {
    await runtime.MEDIA.delete(key);
    throw error;
  }
  return Response.json({ photo: { id: photoId, assetId, url: `/api/media/${assetId}`, createdAt: now } }, { status: 201 });
}
