import { encryptSensitive, isValidIban, normalizeIban } from "../../../lib/sensitive-data";
import { cleanText, jsonError, requireUser, runtimeEnv } from "../../../lib/server";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const profile = await runtimeEnv().DB.prepare(
    `SELECT u.id, u.email, u.name, u.image, p.display_name AS displayName,
            p.iban_country AS ibanCountry, p.iban_last4 AS ibanLast4, p.avatar_asset_id AS avatarAssetId
       FROM user u LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.id = ? LIMIT 1`
  ).bind(user.id).first();
  return Response.json({ profile: profile ? { ...profile, avatarUrl: (profile as { avatarAssetId?: string | null }).avatarAssetId ? `/api/media/${(profile as { avatarAssetId: string }).avatarAssetId}` : (profile as { image?: string | null }).image } : null });
}

export async function PUT(request: Request) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const body = await request.json() as { displayName?: string; iban?: string; bankHolder?: string; address?: string };
  const displayName = cleanText(body.displayName, 80);
  if (!displayName) return jsonError("Le nom est obligatoire.");

  const runtime = runtimeEnv();
  const now = Date.now();
  const statements = [
    runtime.DB.prepare("UPDATE user SET name = ?, updatedAt = ? WHERE id = ?").bind(displayName, now, user.id),
    runtime.DB.prepare(
      `INSERT INTO profiles (user_id, display_name, locale, created_at, updated_at)
       VALUES (?, ?, 'fr-BE', ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET display_name = excluded.display_name, updated_at = excluded.updated_at`
    ).bind(user.id, displayName, now, now),
  ];

  if (body.iban?.trim()) {
    const iban = normalizeIban(body.iban);
    if (!isValidIban(iban)) return jsonError("Cet IBAN n’est pas valide.");
    const holder = cleanText(body.bankHolder || displayName, 100);
    const [encryptedIban, encryptedHolder] = await Promise.all([
      encryptSensitive(iban, user.id, runtime.DATA_ENCRYPTION_KEY),
      encryptSensitive(holder, user.id, runtime.DATA_ENCRYPTION_KEY),
    ]);
    statements.push(runtime.DB.prepare(
      `UPDATE profiles SET iban_ciphertext = ?, iban_iv = ?, iban_last4 = ?, iban_country = ?,
                           bank_holder_ciphertext = ?, bank_holder_iv = ?, updated_at = ?
       WHERE user_id = ?`
    ).bind(encryptedIban.ciphertext, encryptedIban.iv, iban.slice(-4), iban.slice(0, 2), encryptedHolder.ciphertext, encryptedHolder.iv, now, user.id));
  }

  if (body.address?.trim()) {
    const encryptedAddress = await encryptSensitive(cleanText(body.address, 300), user.id, runtime.DATA_ENCRYPTION_KEY);
    statements.push(runtime.DB.prepare("UPDATE profile_addresses SET is_default = 0 WHERE user_id = ?").bind(user.id));
    statements.push(runtime.DB.prepare(
      `INSERT INTO profile_addresses (id, user_id, label, address_ciphertext, address_iv, country_code, is_default, created_at)
       VALUES (?, ?, 'Maison', ?, ?, 'BE', 1, ?)`
    ).bind(crypto.randomUUID(), user.id, encryptedAddress.ciphertext, encryptedAddress.iv, now));
  }

  await runtime.DB.batch(statements);
  return Response.json({ ok: true, profile: { displayName, ibanLast4: body.iban ? normalizeIban(body.iban).slice(-4) : undefined } });
}
