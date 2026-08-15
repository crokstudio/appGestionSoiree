import { jsonError, requireUser, runtimeEnv } from "../../../../lib/server";

type Context = { params: Promise<{ assetId: string }> };

export async function GET(request: Request, context: Context) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const { assetId } = await context.params;
  const runtime = runtimeEnv();
  const asset = await runtime.DB.prepare(
    `SELECT ma.r2_key AS r2Key, ma.mime_type AS mimeType, ma.purpose
       FROM media_assets ma
       LEFT JOIN event_photos ep ON ep.asset_id = ma.id
       LEFT JOIN event_members em ON em.event_id = ep.event_id AND em.user_id = ? AND em.status = 'active'
      WHERE ma.id = ? AND ma.status = 'ready'
        AND (ma.owner_user_id = ? OR ma.purpose = 'avatar' OR em.id IS NOT NULL)
      LIMIT 1`
  ).bind(user.id, assetId, user.id).first<{ r2Key: string; mimeType: string; purpose: string }>();
  if (!asset) return jsonError("Fichier introuvable", 404);
  const object = await runtime.MEDIA.get(asset.r2Key);
  if (!object) return jsonError("Fichier introuvable", 404);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Content-Type", asset.mimeType);
  headers.set("Cache-Control", asset.purpose === "avatar" ? "private, max-age=3600" : "private, max-age=300");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(object.body, { headers });
}
