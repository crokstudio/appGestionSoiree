import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });

// Better Auth core tables. Column names intentionally match Better Auth's
// defaults so Google OAuth and passwordless e-mail can share the same D1.
export const users = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  emailVerified: integer("emailVerified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: timestamp("createdAt").notNull(),
  updatedAt: timestamp("updatedAt").notNull(),
}, (table) => [uniqueIndex("user_email_unique").on(table.email)]);

export const sessions = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expiresAt").notNull(),
  token: text("token").notNull(),
  createdAt: timestamp("createdAt").notNull(),
  updatedAt: timestamp("updatedAt").notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (table) => [
  uniqueIndex("session_token_unique").on(table.token),
  index("idx_session_user_expires").on(table.userId, table.expiresAt),
]);

export const accounts = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("createdAt").notNull(),
  updatedAt: timestamp("updatedAt").notNull(),
}, (table) => [
  index("idx_account_user").on(table.userId),
  uniqueIndex("account_provider_unique").on(table.providerId, table.accountId),
]);

export const verifications = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt"),
  updatedAt: timestamp("updatedAt"),
}, (table) => [
  index("idx_verification_identifier").on(table.identifier),
  index("idx_verification_expires").on(table.expiresAt),
]);

export const mediaAssets = sqliteTable("media_assets", {
  id: text("id").primaryKey(),
  ownerUserId: text("owner_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  purpose: text("purpose", { enum: ["avatar", "event_photo", "expense_receipt"] }).notNull(),
  r2Key: text("r2_key").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  status: text("status", { enum: ["uploading", "ready", "delete_pending", "deleted", "rejected"] }).notNull().default("uploading"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  deleteAfter: timestamp("delete_after"),
}, (table) => [
  uniqueIndex("media_assets_r2_key_unique").on(table.r2Key),
  index("idx_media_owner").on(table.ownerUserId),
  index("idx_media_cleanup").on(table.status, table.deleteAfter),
  check("media_size_positive", sql`${table.sizeBytes} > 0`),
]);

export const profiles = sqliteTable("profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  avatarAssetId: text("avatar_asset_id").references(() => mediaAssets.id, { onDelete: "set null" }),
  locale: text("locale").notNull().default("fr-BE"),
  ibanCiphertext: text("iban_ciphertext"),
  ibanIv: text("iban_iv"),
  ibanLast4: text("iban_last4"),
  ibanCountry: text("iban_country"),
  bankHolderCiphertext: text("bank_holder_ciphertext"),
  bankHolderIv: text("bank_holder_iv"),
  encryptionKeyVersion: integer("encryption_key_version").notNull().default(1),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: timestamp("updated_at").notNull().default(sql`(unixepoch() * 1000)`),
});

export const profileAddresses = sqliteTable("profile_addresses", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  label: text("label").notNull().default("Maison"),
  addressCiphertext: text("address_ciphertext").notNull(),
  addressIv: text("address_iv").notNull(),
  countryCode: text("country_code").notNull().default("BE"),
  isDefault: integer("is_default", { mode: "boolean" }).notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [index("idx_profile_address_user").on(table.userId)]);

export const notificationPreferences = sqliteTable("notification_preferences", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  eventEmailEnabled: integer("event_email_enabled", { mode: "boolean" }).notNull().default(true),
  debtEmailEnabled: integer("debt_email_enabled", { mode: "boolean" }).notNull().default(true),
  reminderCooldownHours: integer("reminder_cooldown_hours").notNull().default(72),
  updatedAt: timestamp("updated_at").notNull().default(sql`(unixepoch() * 1000)`),
});

// Financial books deliberately outlive events. sourceEventId is a snapshot,
// not a foreign key, so an expired event can be purged without erasing debts.
export const financeBooks = sqliteTable("finance_books", {
  id: text("id").primaryKey(),
  sourceEventId: text("source_event_id").notNull(),
  eventTitleSnapshot: text("event_title_snapshot").notNull(),
  currency: text("currency").notNull().default("EUR"),
  status: text("status", { enum: ["open", "locked", "settled"] }).notNull().default("open"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  lockedAt: timestamp("locked_at"),
  settledAt: timestamp("settled_at"),
  retentionUntil: timestamp("retention_until"),
}, (table) => [uniqueIndex("finance_book_event_unique").on(table.sourceEventId)]);

export const events = sqliteTable("events", {
  id: text("id").primaryKey(),
  financeBookId: text("finance_book_id").notNull().references(() => financeBooks.id, { onDelete: "restrict" }),
  creatorUserId: text("creator_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  startsAt: timestamp("starts_at").notNull(),
  endsAt: timestamp("ends_at").notNull(),
  timezone: text("timezone").notNull().default("Europe/Brussels"),
  placeLabel: text("place_label"),
  addressCiphertext: text("address_ciphertext"),
  addressIv: text("address_iv"),
  joinPolicy: text("join_policy", { enum: ["open", "approval"] }).notNull().default("approval"),
  deleteDelayHours: integer("delete_delay_hours").notNull().default(24),
  purgeAt: timestamp("purge_at").notNull(),
  status: text("status", { enum: ["draft", "active", "ended", "purging"] }).notNull().default("active"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: timestamp("updated_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  uniqueIndex("event_finance_book_unique").on(table.financeBookId),
  index("idx_events_purge").on(table.status, table.purgeAt),
  index("idx_events_creator_start").on(table.creatorUserId, table.startsAt),
  check("event_times_valid", sql`${table.endsAt} > ${table.startsAt}`),
  check("event_delete_delay_valid", sql`${table.deleteDelayHours} IN (0, 24, 48)`),
]);

export const eventMembers = sqliteTable("event_members", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  role: text("role", { enum: ["organizer", "participant"] }).notNull().default("participant"),
  status: text("status", { enum: ["pending", "active", "declined", "left", "removed"] }).notNull().default("pending"),
  requestedAt: timestamp("requested_at").notNull().default(sql`(unixepoch() * 1000)`),
  joinedAt: timestamp("joined_at"),
  approvedAt: timestamp("approved_at"),
}, (table) => [
  uniqueIndex("event_member_user_unique").on(table.eventId, table.userId),
  index("idx_event_members_event_status").on(table.eventId, table.status, table.role),
  index("idx_event_members_user_status").on(table.userId, table.status),
]);

export const eventInvites = sqliteTable("event_invites", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  createdByMemberId: text("created_by_member_id").notNull().references(() => eventMembers.id, { onDelete: "restrict" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at"),
  maxUses: integer("max_uses"),
  useCount: integer("use_count").notNull().default(0),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  uniqueIndex("event_invite_token_unique").on(table.tokenHash),
  index("idx_event_invites_active").on(table.eventId, table.revokedAt, table.expiresAt),
]);

export const chatMessages = sqliteTable("chat_messages", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  senderMemberId: text("sender_member_id").notNull().references(() => eventMembers.id, { onDelete: "restrict" }),
  clientMessageId: text("client_message_id").notNull(),
  body: text("body").notNull(),
  kind: text("kind", { enum: ["user", "system"] }).notNull().default("user"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  editedAt: timestamp("edited_at"),
  deletedAt: timestamp("deleted_at"),
}, (table) => [
  uniqueIndex("chat_client_message_unique").on(table.eventId, table.senderMemberId, table.clientMessageId),
  index("idx_chat_event_created").on(table.eventId, table.createdAt, table.id),
  check("chat_body_length", sql`length(${table.body}) BETWEEN 1 AND 2000`),
]);

export const eventModules = sqliteTable("event_modules", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  createdByMemberId: text("created_by_member_id").notNull().references(() => eventMembers.id, { onDelete: "restrict" }),
  templateSlug: text("template_slug"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  icon: text("icon").notNull().default("list"),
  mode: text("mode", { enum: ["allocation", "contribution", "poll_single", "poll_multiple"] }).notNull(),
  configJson: text("config_json").notNull().default("{}"),
  status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: timestamp("updated_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [index("idx_modules_event_status").on(table.eventId, table.status, table.sortOrder)]);

export const moduleItems = sqliteTable("module_items", {
  id: text("id").primaryKey(),
  moduleId: text("module_id").notNull().references(() => eventModules.id, { onDelete: "cascade" }),
  createdByMemberId: text("created_by_member_id").notNull().references(() => eventMembers.id, { onDelete: "restrict" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  capacity: integer("capacity"),
  metadataJson: text("metadata_json").notNull().default("{}"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  index("idx_module_items_order").on(table.moduleId, table.sortOrder),
  check("module_item_capacity_valid", sql`${table.capacity} IS NULL OR ${table.capacity} >= 0`),
]);

export const moduleSelections = sqliteTable("module_selections", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull().references(() => moduleItems.id, { onDelete: "cascade" }),
  memberId: text("member_id").notNull().references(() => eventMembers.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull().default(1),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  uniqueIndex("module_selection_member_unique").on(table.itemId, table.memberId),
  index("idx_module_selections_member").on(table.memberId),
  check("module_selection_quantity_positive", sql`${table.quantity} > 0`),
]);

export const eventTasks = sqliteTable("event_tasks", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  createdByMemberId: text("created_by_member_id").notNull().references(() => eventMembers.id, { onDelete: "restrict" }),
  title: text("title").notNull(),
  status: text("status", { enum: ["open", "completed", "cancelled"] }).notNull().default("open"),
  assigneeLimit: integer("assignee_limit").notNull().default(1),
  dueAt: timestamp("due_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [index("idx_tasks_event_status_due").on(table.eventId, table.status, table.dueAt)]);

export const taskAssignments = sqliteTable("task_assignments", {
  taskId: text("task_id").notNull().references(() => eventTasks.id, { onDelete: "cascade" }),
  memberId: text("member_id").notNull().references(() => eventMembers.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["claimed", "completed", "withdrawn"] }).notNull().default("claimed"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  primaryKey({ columns: [table.taskId, table.memberId] }),
  index("idx_task_assignments_member").on(table.memberId, table.status),
]);

export const eventPhotos = sqliteTable("event_photos", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  assetId: text("asset_id").notNull().references(() => mediaAssets.id, { onDelete: "restrict" }),
  uploaderMemberId: text("uploader_member_id").notNull().references(() => eventMembers.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  uniqueIndex("event_photo_asset_unique").on(table.assetId),
  index("idx_event_photos_created").on(table.eventId, table.createdAt),
]);

export const financeParticipants = sqliteTable("finance_participants", {
  id: text("id").primaryKey(),
  bookId: text("book_id").notNull().references(() => financeBooks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  displayNameSnapshot: text("display_name_snapshot").notNull(),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  uniqueIndex("finance_participant_user_unique").on(table.bookId, table.userId),
  index("idx_finance_participant_user").on(table.userId, table.bookId),
]);

export const expenses = sqliteTable("expenses", {
  id: text("id").primaryKey(),
  bookId: text("book_id").notNull().references(() => financeBooks.id, { onDelete: "cascade" }),
  createdByParticipantId: text("created_by_participant_id").notNull().references(() => financeParticipants.id, { onDelete: "restrict" }),
  description: text("description").notNull(),
  category: text("category").notNull().default("other"),
  amountMinor: integer("amount_minor").notNull(),
  splitMethod: text("split_method", { enum: ["equal", "exact", "shares", "percentage"] }).notNull().default("equal"),
  spentAt: timestamp("spent_at").notNull(),
  status: text("status", { enum: ["draft", "posted", "void"] }).notNull().default("posted"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: timestamp("updated_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  index("idx_expenses_book_status_spent").on(table.bookId, table.status, table.spentAt),
  check("expense_amount_positive", sql`${table.amountMinor} > 0`),
]);

export const expensePayers = sqliteTable("expense_payers", {
  expenseId: text("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  participantId: text("participant_id").notNull().references(() => financeParticipants.id, { onDelete: "restrict" }),
  paidMinor: integer("paid_minor").notNull(),
}, (table) => [
  primaryKey({ columns: [table.expenseId, table.participantId] }),
  index("idx_expense_payers_participant").on(table.participantId),
  check("expense_payer_amount_positive", sql`${table.paidMinor} > 0`),
]);

export const expenseShares = sqliteTable("expense_shares", {
  expenseId: text("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  participantId: text("participant_id").notNull().references(() => financeParticipants.id, { onDelete: "restrict" }),
  inputUnits: integer("input_units").notNull().default(1),
  owedMinor: integer("owed_minor").notNull(),
}, (table) => [
  primaryKey({ columns: [table.expenseId, table.participantId] }),
  index("idx_expense_shares_participant").on(table.participantId),
  check("expense_share_nonnegative", sql`${table.owedMinor} >= 0`),
]);

export const debtObligations = sqliteTable("debt_obligations", {
  id: text("id").primaryKey(),
  bookId: text("book_id").notNull().references(() => financeBooks.id, { onDelete: "cascade" }),
  debtorParticipantId: text("debtor_participant_id").notNull().references(() => financeParticipants.id, { onDelete: "restrict" }),
  creditorParticipantId: text("creditor_participant_id").notNull().references(() => financeParticipants.id, { onDelete: "restrict" }),
  originalMinor: integer("original_minor").notNull(),
  outstandingMinor: integer("outstanding_minor").notNull(),
  currency: text("currency").notNull().default("EUR"),
  status: text("status", { enum: ["open", "settled", "cancelled"] }).notNull().default("open"),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  settledAt: timestamp("settled_at"),
}, (table) => [
  uniqueIndex("debt_pair_book_unique").on(table.bookId, table.debtorParticipantId, table.creditorParticipantId),
  index("idx_debt_debtor_status").on(table.debtorParticipantId, table.status),
  index("idx_debt_creditor_status").on(table.creditorParticipantId, table.status),
  check("debt_parties_distinct", sql`${table.debtorParticipantId} <> ${table.creditorParticipantId}`),
  check("debt_outstanding_valid", sql`${table.outstandingMinor} >= 0 AND ${table.outstandingMinor} <= ${table.originalMinor}`),
]);

export const reimbursements = sqliteTable("reimbursements", {
  id: text("id").primaryKey(),
  obligationId: text("obligation_id").notNull().references(() => debtObligations.id, { onDelete: "restrict" }),
  initiatedByParticipantId: text("initiated_by_participant_id").notNull().references(() => financeParticipants.id, { onDelete: "restrict" }),
  amountMinor: integer("amount_minor").notNull(),
  status: text("status", { enum: ["initiated", "marked_paid", "confirmed", "rejected", "cancelled"] }).notNull().default("initiated"),
  paymentReference: text("payment_reference").notNull(),
  clientRequestId: text("client_request_id").notNull(),
  createdAt: timestamp("created_at").notNull().default(sql`(unixepoch() * 1000)`),
  markedPaidAt: timestamp("marked_paid_at"),
  confirmedAt: timestamp("confirmed_at"),
}, (table) => [
  uniqueIndex("reimbursement_client_request_unique").on(table.clientRequestId),
  index("idx_reimbursement_obligation_status").on(table.obligationId, table.status, table.createdAt),
  check("reimbursement_amount_positive", sql`${table.amountMinor} > 0`),
]);

export const debtReminders = sqliteTable("debt_reminders", {
  id: text("id").primaryKey(),
  obligationId: text("obligation_id").notNull().references(() => debtObligations.id, { onDelete: "cascade" }),
  requestedByUserId: text("requested_by_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  recipientUserId: text("recipient_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cooldownBucket: text("cooldown_bucket").notNull(),
  emailStatus: text("email_status", { enum: ["not_requested", "queued", "sent", "failed", "suppressed"] }).notNull().default("not_requested"),
  requestedAt: timestamp("requested_at").notNull().default(sql`(unixepoch() * 1000)`),
}, (table) => [
  uniqueIndex("debt_reminder_cooldown_unique").on(table.obligationId, table.requestedByUserId, table.cooldownBucket),
  index("idx_debt_reminder_recipient").on(table.recipientUserId, table.requestedAt),
]);
