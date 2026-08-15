import { jsonError, requireUser, runtimeEnv } from "../../../../lib/server";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Aucune photo reçue.");
  if (!allowedTypes.has(file.type) || file.size <= 0 || file.size > 5 * 1024 * 1024) return jsonError("Utilise une image JPG, PNG ou WebP de moins de 5 Mo.");
  const runtime = runtimeEnv();
  const previous = await runtime.DB.prepare(
    "SELECT p.avatar_asset_id AS assetId, ma.r2_key AS r2Key FROM profiles p LEFT JOIN media_assets ma ON ma.id = p.avatar_asset_id WHERE p.user_id = ? LIMIT 1"
  ).bind(user.id).first<{ assetId: string | null; r2Key: string | null }>();
  const assetId = crypto.randomUUID();
  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const key = `profiles/${user.id}/avatar-${assetId}.${extension}`;
  const now = Date.now();
  await runtime.MEDIA.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type, cacheControl: "private, max-age=3600" } });
  try {
    await runtime.DB.batch([
      runtime.DB.prepare("INSERT INTO media_assets (id, owner_user_id, purpose, r2_key, mime_type, size_bytes, status, created_at) VALUES (?, ?, 'avatar', ?, ?, ?, 'ready', ?)").bind(assetId, user.id, key, file.type, file.size, now),
      runtime.DB.prepare("INSERT INTO profiles (user_id, display_name, avatar_asset_id, locale, created_at, updated_at) VALUES (?, ?, ?, 'fr-BE', ?, ?) ON CONFLICT(user_id) DO UPDATE SET avatar_asset_id = excluded.avatar_asset_id, updated_at = excluded.updated_at").bind(user.id, user.name, assetId, now, now),
    ]);
  } catch (error) {
    await runtime.MEDIA.delete(key);
    throw error;
  }
  if (previous?.r2Key) await runtime.MEDIA.delete(previous.r2Key);
  if (previous?.assetId) await runtime.DB.prepare("DELETE FROM media_assets WHERE id = ?").bind(previous.assetId).run();
  return Response.json({ avatarUrl: `/api/media/${assetId}` }, { status: 201 });
}
