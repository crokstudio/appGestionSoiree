/** Cloudflare Worker entry point and scheduled cleanup for Bande. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

type ExpiredEvent = { id: string; financeBookId: string };
type BalanceRow = { participantId: string; balanceMinor: number };

async function lockFinancialBook(env: Env, bookId: string) {
  const book = await env.DB.prepare("SELECT status FROM finance_books WHERE id = ? LIMIT 1").bind(bookId).first<{ status: string }>();
  if (!book || book.status !== "open") return;
  const { results } = await env.DB.prepare(
    `SELECT participantId, SUM(delta) AS balanceMinor FROM (
       SELECT p.participant_id AS participantId, SUM(p.paid_minor) AS delta
         FROM expense_payers p JOIN expenses e ON e.id = p.expense_id
        WHERE e.book_id = ? AND e.status = 'posted' GROUP BY p.participant_id
       UNION ALL
       SELECT s.participant_id AS participantId, -SUM(s.owed_minor) AS delta
         FROM expense_shares s JOIN expenses e ON e.id = s.expense_id
        WHERE e.book_id = ? AND e.status = 'posted' GROUP BY s.participant_id
     ) GROUP BY participantId HAVING balanceMinor <> 0`
  ).bind(bookId, bookId).all<BalanceRow>();

  const debtors = results.filter((row) => row.balanceMinor < 0).map((row) => ({ ...row, remaining: -row.balanceMinor }));
  const creditors = results.filter((row) => row.balanceMinor > 0).map((row) => ({ ...row, remaining: row.balanceMinor }));
  const statements: D1PreparedStatement[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;
  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amount = Math.min(debtor.remaining, creditor.remaining);
    statements.push(env.DB.prepare(
      `INSERT INTO debt_obligations
       (id, book_id, debtor_participant_id, creditor_participant_id, original_minor, outstanding_minor, currency, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'EUR', 'open', ?)`
    ).bind(crypto.randomUUID(), bookId, debtor.participantId, creditor.participantId, amount, amount, Date.now()));
    debtor.remaining -= amount;
    creditor.remaining -= amount;
    if (debtor.remaining === 0) debtorIndex += 1;
    if (creditor.remaining === 0) creditorIndex += 1;
  }
  const settled = statements.length === 0;
  statements.push(env.DB.prepare(
    "UPDATE finance_books SET status = ?, locked_at = ?, settled_at = ? WHERE id = ? AND status = 'open'"
  ).bind(settled ? "settled" : "locked", Date.now(), settled ? Date.now() : null, bookId));
  await env.DB.batch(statements);
}

async function purgeEvent(env: Env, event: ExpiredEvent) {
  await lockFinancialBook(env, event.financeBookId);
  const book = await env.DB.prepare("SELECT status FROM finance_books WHERE id = ?").bind(event.financeBookId).first<{ status: string }>();
  if (!book || (book.status !== "locked" && book.status !== "settled")) return;
  const { results: assets } = await env.DB.prepare(
    "SELECT ma.id, ma.r2_key AS r2Key FROM media_assets ma JOIN event_photos ep ON ep.asset_id = ma.id WHERE ep.event_id = ?"
  ).bind(event.id).all<{ id: string; r2Key: string }>();
  if (assets.length) await env.MEDIA.delete(assets.map((asset) => asset.r2Key));
  const statements: D1PreparedStatement[] = [
    env.DB.prepare("DELETE FROM module_selections WHERE item_id IN (SELECT mi.id FROM module_items mi JOIN event_modules em ON em.id = mi.module_id WHERE em.event_id = ?)").bind(event.id),
    env.DB.prepare("DELETE FROM module_items WHERE module_id IN (SELECT id FROM event_modules WHERE event_id = ?)").bind(event.id),
    env.DB.prepare("DELETE FROM event_modules WHERE event_id = ?").bind(event.id),
    env.DB.prepare("DELETE FROM task_assignments WHERE task_id IN (SELECT id FROM event_tasks WHERE event_id = ?)").bind(event.id),
    env.DB.prepare("DELETE FROM event_tasks WHERE event_id = ?").bind(event.id),
    env.DB.prepare("DELETE FROM chat_messages WHERE event_id = ?").bind(event.id),
    env.DB.prepare("DELETE FROM event_invites WHERE event_id = ?").bind(event.id),
    env.DB.prepare("DELETE FROM event_photos WHERE event_id = ?").bind(event.id),
    env.DB.prepare("DELETE FROM event_members WHERE event_id = ?").bind(event.id),
    env.DB.prepare("DELETE FROM events WHERE id = ?").bind(event.id),
    env.DB.prepare("DELETE FROM expense_payers WHERE expense_id IN (SELECT id FROM expenses WHERE book_id = ?)").bind(event.financeBookId),
    env.DB.prepare("DELETE FROM expense_shares WHERE expense_id IN (SELECT id FROM expenses WHERE book_id = ?)").bind(event.financeBookId),
    env.DB.prepare("DELETE FROM expenses WHERE book_id = ?").bind(event.financeBookId),
  ];
  if (assets.length) {
    const placeholders = assets.map(() => "?").join(",");
    statements.push(env.DB.prepare(`DELETE FROM media_assets WHERE id IN (${placeholders})`).bind(...assets.map((asset) => asset.id)));
  }
  await env.DB.batch(statements);
}

async function purgeExpiredEvents(env: Env) {
  const { results } = await env.DB.prepare(
    "SELECT id, finance_book_id AS financeBookId FROM events WHERE purge_at <= ? AND status IN ('active', 'ended') ORDER BY purge_at ASC LIMIT 20"
  ).bind(Date.now()).all<ExpiredEvent>();
  for (const event of results) {
    try { await purgeEvent(env, event); }
    catch (error) { console.error("Purge Bande échouée", event.id, error); }
  }
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(purgeExpiredEvents(env));
  },
};

export default worker;
