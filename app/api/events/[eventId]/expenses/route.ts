import { allocateExpense, SplitInput, SplitMethod } from "../../../../../lib/split";
import { cleanText, jsonError, requireEventMember, runtimeEnv } from "../../../../../lib/server";

type Context = { params: Promise<{ eventId: string }> };

export async function GET(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  const runtime = runtimeEnv();
  const [{ results }, { results: participantRows }] = await Promise.all([
    runtime.DB.prepare(
    `SELECT e.id, e.description, e.category, e.amount_minor AS amountMinor, e.split_method AS splitMethod,
            e.spent_at AS spentAt, fp.display_name_snapshot AS createdBy
       FROM expenses e JOIN finance_participants fp ON fp.id = e.created_by_participant_id
      WHERE e.book_id = ? AND e.status = 'posted' ORDER BY e.spent_at DESC, e.created_at DESC`
    ).bind(member.financeBookId).all(),
    runtime.DB.prepare(
      `SELECT id, user_id AS userId, display_name_snapshot AS name
         FROM finance_participants WHERE book_id = ? ORDER BY created_at ASC`
    ).bind(member.financeBookId).all(),
  ]);
  const currentParticipant = (participantRows as Array<{ id: string; userId: string }>).find((participant) => participant.userId === member.id);
  return Response.json({ expenses: results, participants: participantRows, currentParticipantId: currentParticipant?.id ?? null });
}

export async function POST(request: Request, context: Context) {
  const { eventId } = await context.params;
  const member = await requireEventMember(request, eventId);
  if (!member) return jsonError("Accès refusé", 403);
  if (member.status !== "active" || Date.now() >= member.endsAt) return jsonError("Les dépenses de cette soirée sont clôturées.", 409);
  const body = await request.json() as {
    description?: string; category?: string; amountMinor?: number; payerId?: string;
    splitMethod?: SplitMethod; participants?: SplitInput[]; spentAt?: string | number;
  };
  const description = cleanText(body.description, 180);
  if (!description) return jsonError("Le libellé est obligatoire.");
  const amountMinor = Number(body.amountMinor);
  const method = (["equal", "exact", "shares", "percentage"] as string[]).includes(body.splitMethod || "") ? body.splitMethod as SplitMethod : "equal";
  let shares;
  try { shares = allocateExpense(amountMinor, method, body.participants ?? []); }
  catch (error) { return jsonError(error instanceof Error ? error.message : "Répartition invalide"); }
  const runtime = runtimeEnv();
  const book = await runtime.DB.prepare("SELECT status FROM finance_books WHERE id = ? LIMIT 1").bind(member.financeBookId).first<{ status: string }>();
  if (!book || book.status !== "open") return jsonError("Les comptes de cette soirée sont déjà clôturés.", 409);
  const participantIds = [...new Set([body.payerId, ...shares.map((share) => share.participantId)].filter(Boolean))] as string[];
  const placeholders = participantIds.map(() => "?").join(",");
  const valid = await runtime.DB.prepare(
    `SELECT COUNT(*) AS count FROM finance_participants WHERE book_id = ? AND id IN (${placeholders})`
  ).bind(member.financeBookId, ...participantIds).first<{ count: number }>();
  if (!valid || valid.count !== participantIds.length) return jsonError("Une personne ne fait pas partie de cette soirée.", 403);
  const payerId = body.payerId || participantIds[0];
  if (!payerId) return jsonError("Choisis un payeur.");
  const expenseId = crypto.randomUUID();
  const now = Date.now();
  const spentAt = body.spentAt ? new Date(body.spentAt).getTime() : now;
  const statements: D1PreparedStatement[] = [
    runtime.DB.prepare(
      "INSERT INTO expenses (id, book_id, created_by_participant_id, description, category, amount_minor, split_method, spent_at, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?)"
    ).bind(expenseId, member.financeBookId, payerId, description, cleanText(body.category, 40) || "other", amountMinor, method, Number.isFinite(spentAt) ? spentAt : now, now, now),
    runtime.DB.prepare("INSERT INTO expense_payers (expense_id, participant_id, paid_minor) VALUES (?, ?, ?)").bind(expenseId, payerId, amountMinor),
    ...shares.map((share) => runtime.DB.prepare("INSERT INTO expense_shares (expense_id, participant_id, input_units, owed_minor) VALUES (?, ?, ?, ?)").bind(expenseId, share.participantId, share.inputUnits, share.owedMinor)),
  ];
  await runtime.DB.batch(statements);
  return Response.json({ expense: { id: expenseId, description, amountMinor, splitMethod: method, shares } }, { status: 201 });
}
