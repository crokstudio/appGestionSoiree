import { cleanText, jsonError, requireUser, runtimeEnv } from "../../../../../lib/server";

type Context = { params: Promise<{ obligationId: string }> };

export async function POST(request: Request, context: Context) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const { obligationId } = await context.params;
  const runtime = runtimeEnv();
  const debt = await runtime.DB.prepare(
    `SELECT d.outstanding_minor AS outstandingMinor, debtor.id AS debtorParticipantId
       FROM debt_obligations d JOIN finance_participants debtor ON debtor.id = d.debtor_participant_id
      WHERE d.id = ? AND d.status = 'open' AND debtor.user_id = ? LIMIT 1`
  ).bind(obligationId, user.id).first<{ outstandingMinor: number; debtorParticipantId: string }>();
  if (!debt) return jsonError("Dette introuvable", 404);
  const pending = await runtime.DB.prepare(
    "SELECT id FROM reimbursements WHERE obligation_id = ? AND status = 'marked_paid' LIMIT 1"
  ).bind(obligationId).first<{ id: string }>();
  if (pending) return Response.json({ reimbursement: { id: pending.id, status: "marked_paid" } });
  const body = await request.json().catch(() => ({})) as { reference?: string; clientRequestId?: string };
  const id = crypto.randomUUID();
  const clientRequestId = cleanText(body.clientRequestId, 100) || crypto.randomUUID();
  const inserted = await runtime.DB.prepare(
    `INSERT INTO reimbursements
       (id, obligation_id, initiated_by_participant_id, amount_minor, status, payment_reference, client_request_id, created_at, marked_paid_at)
     SELECT ?, ?, ?, ?, 'marked_paid', ?, ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM reimbursements WHERE obligation_id = ? AND status = 'marked_paid'
      )`
  ).bind(id, obligationId, debt.debtorParticipantId, debt.outstandingMinor, cleanText(body.reference, 140) || `BANDE-${obligationId.slice(0, 8)}`, clientRequestId, Date.now(), Date.now(), obligationId).run();
  if (!inserted.meta.changes) {
    const existing = await runtime.DB.prepare(
      "SELECT id FROM reimbursements WHERE obligation_id = ? AND status = 'marked_paid' LIMIT 1"
    ).bind(obligationId).first<{ id: string }>();
    return Response.json({ reimbursement: { id: existing?.id, status: "marked_paid" } });
  }
  return Response.json({ reimbursement: { id, status: "marked_paid" } }, { status: 201 });
}

export async function PATCH(request: Request, context: Context) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const { obligationId } = await context.params;
  const runtime = runtimeEnv();
  const debt = await runtime.DB.prepare(
    `SELECT d.outstanding_minor AS outstandingMinor, d.book_id AS bookId
       FROM debt_obligations d JOIN finance_participants creditor ON creditor.id = d.creditor_participant_id
      WHERE d.id = ? AND d.status = 'open' AND creditor.user_id = ? LIMIT 1`
  ).bind(obligationId, user.id).first<{ outstandingMinor: number; bookId: string }>();
  if (!debt) return jsonError("Dette introuvable", 404);
  const reimbursement = await runtime.DB.prepare(
    "SELECT id, amount_minor AS amountMinor FROM reimbursements WHERE obligation_id = ? AND status = 'marked_paid' ORDER BY marked_paid_at ASC LIMIT 1"
  ).bind(obligationId).first<{ id: string; amountMinor: number }>();
  if (!reimbursement) return jsonError("Aucun remboursement à confirmer", 404);
  const remaining = Math.max(0, debt.outstandingMinor - reimbursement.amountMinor);
  const now = Date.now();
  await runtime.DB.batch([
    runtime.DB.prepare("UPDATE reimbursements SET status = 'confirmed', confirmed_at = ? WHERE id = ? AND status = 'marked_paid'").bind(now, reimbursement.id),
    runtime.DB.prepare("UPDATE debt_obligations SET outstanding_minor = ?, status = ?, settled_at = ? WHERE id = ?").bind(remaining, remaining === 0 ? "settled" : "open", remaining === 0 ? now : null, obligationId),
    runtime.DB.prepare("UPDATE finance_books SET status = 'settled', settled_at = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM debt_obligations WHERE book_id = ? AND status = 'open' AND id <> ?)").bind(now, debt.bookId, debt.bookId, obligationId),
  ]);
  return Response.json({ ok: true, outstandingMinor: remaining });
}
