import { jsonError, requireUser, runtimeEnv } from "../../../../../lib/server";

type Context = { params: Promise<{ obligationId: string }> };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

export async function POST(request: Request, context: Context) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const { obligationId } = await context.params;
  const runtime = runtimeEnv();
  const debt = await runtime.DB.prepare(
    `SELECT d.id, d.outstanding_minor AS outstandingMinor, d.currency,
            creditor.user_id AS creditorUserId, debtor.user_id AS debtorUserId,
            debtor.display_name_snapshot AS debtorName, creditor.display_name_snapshot AS creditorName,
            u.email AS recipientEmail, b.event_title_snapshot AS eventTitle
       FROM debt_obligations d JOIN finance_books b ON b.id = d.book_id
       JOIN finance_participants debtor ON debtor.id = d.debtor_participant_id
       JOIN finance_participants creditor ON creditor.id = d.creditor_participant_id
       JOIN user u ON u.id = debtor.user_id
      WHERE d.id = ? AND d.status = 'open' AND creditor.user_id = ? LIMIT 1`
  ).bind(obligationId, user.id).first<{
    id: string; outstandingMinor: number; currency: string; creditorUserId: string; debtorUserId: string;
    debtorName: string; creditorName: string; recipientEmail: string; eventTitle: string;
  }>();
  if (!debt) return jsonError("Dette introuvable", 404);
  const bucket = new Date().toISOString().slice(0, 10);
  const recent = await runtime.DB.prepare(
    "SELECT requested_at AS requestedAt FROM debt_reminders WHERE obligation_id = ? AND requested_by_user_id = ? ORDER BY requested_at DESC LIMIT 1"
  ).bind(obligationId, user.id).first<{ requestedAt: number }>();
  if (recent && Date.now() - recent.requestedAt < 72 * 3_600_000) return jsonError("Un rappel a déjà été envoyé récemment. Réessaie dans 72 h.", 429);
  const reminderId = crypto.randomUUID();
  let emailStatus = "not_requested";
  const body = await request.json().catch(() => ({})) as { email?: boolean };
  if (body.email && runtime.RESEND_API_KEY && runtime.EMAIL_FROM) {
    const amount = new Intl.NumberFormat("fr-BE", { style: "currency", currency: debt.currency }).format(debt.outstandingMinor / 100);
    const creditorName = escapeHtml(debt.creditorName);
    const eventTitle = escapeHtml(debt.eventTitle);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${runtime.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: runtime.EMAIL_FROM, to: debt.recipientEmail, subject: `${debt.creditorName} t’a envoyé un rappel sur Bande`, html: `<div style="font-family:Arial,sans-serif;color:#211c2a;max-width:520px;margin:auto;padding:32px"><h1>Petit rappel, sans pression 👋</h1><p>Il reste <strong>${amount}</strong> à rembourser à ${creditorName} pour « ${eventTitle} ».</p><p>Connecte-toi à Bande pour retrouver l’IBAN et la référence du virement.</p></div>` }),
    });
    emailStatus = response.ok ? "sent" : "failed";
  }
  await runtime.DB.prepare(
    "INSERT INTO debt_reminders (id, obligation_id, requested_by_user_id, recipient_user_id, cooldown_bucket, email_status, requested_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).bind(reminderId, obligationId, user.id, debt.debtorUserId, bucket, emailStatus, Date.now()).run();
  return Response.json({ ok: true, emailStatus, nextReminderAt: Date.now() + 72 * 3_600_000 });
}
