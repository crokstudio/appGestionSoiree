import { decryptSensitive } from "../../../lib/sensitive-data";
import { jsonError, requireUser, runtimeEnv } from "../../../lib/server";

type DebtRow = {
  id: string; outstandingMinor: number; currency: string; eventTitle: string;
  debtorUserId: string; debtorName: string; creditorUserId: string; creditorName: string;
  ibanCiphertext: string | null; ibanIv: string | null; holderCiphertext: string | null; holderIv: string | null;
  lastReminderAt: number | null; paymentPending: number;
};

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (!user) return jsonError("Connexion requise", 401);
  const runtime = runtimeEnv();
  const { results } = await runtime.DB.prepare(
    `SELECT d.id, d.outstanding_minor AS outstandingMinor, d.currency,
            b.event_title_snapshot AS eventTitle,
            debtor.user_id AS debtorUserId, debtor.display_name_snapshot AS debtorName,
            creditor.user_id AS creditorUserId, creditor.display_name_snapshot AS creditorName,
            p.iban_ciphertext AS ibanCiphertext, p.iban_iv AS ibanIv,
            p.bank_holder_ciphertext AS holderCiphertext, p.bank_holder_iv AS holderIv,
            (SELECT MAX(requested_at) FROM debt_reminders r WHERE r.obligation_id = d.id) AS lastReminderAt,
            EXISTS(SELECT 1 FROM reimbursements pay WHERE pay.obligation_id = d.id AND pay.status = 'marked_paid') AS paymentPending
       FROM debt_obligations d
       JOIN finance_books b ON b.id = d.book_id
       JOIN finance_participants debtor ON debtor.id = d.debtor_participant_id
       JOIN finance_participants creditor ON creditor.id = d.creditor_participant_id
       LEFT JOIN profiles p ON p.user_id = creditor.user_id
      WHERE d.status = 'open' AND d.outstanding_minor > 0
        AND (debtor.user_id = ? OR creditor.user_id = ?)
      ORDER BY d.created_at DESC`
  ).bind(user.id, user.id).all<DebtRow>();

  const debts = await Promise.all(results.map(async (row) => {
    let iban: string | null = null;
    let bankHolder: string | null = null;
    if (row.debtorUserId === user.id && row.ibanCiphertext && row.ibanIv) {
      try {
        iban = await decryptSensitive(row.ibanCiphertext, row.ibanIv, row.creditorUserId, runtime.DATA_ENCRYPTION_KEY);
        if (row.holderCiphertext && row.holderIv) bankHolder = await decryptSensitive(row.holderCiphertext, row.holderIv, row.creditorUserId, runtime.DATA_ENCRYPTION_KEY);
      } catch { /* Keep payment details unavailable if key rotation is incomplete. */ }
    }
    return {
      id: row.id,
      direction: row.debtorUserId === user.id ? "outgoing" : "incoming",
      amountMinor: row.outstandingMinor,
      currency: row.currency,
      eventTitle: row.eventTitle,
      personName: row.debtorUserId === user.id ? row.creditorName : row.debtorName,
      iban,
      bankHolder,
      lastReminderAt: row.lastReminderAt,
      paymentPending: Boolean(row.paymentPending),
    };
  }));
  return Response.json({ debts });
}
