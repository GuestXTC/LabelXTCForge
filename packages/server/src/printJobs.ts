import { randomUUID } from "node:crypto";
import type { Db } from "./db.js";

/**
 * How the bytes left the machine. `native` is the OS print queue fed with the
 * printer's own language, `raw` is the socket / RAW spool path, `gdi` is the
 * rendered bitmap through a driver, and `local` is a desktop-only record the
 * shell imported so one list can show both sources.
 */
export type PrintChannel = "native" | "raw" | "gdi" | "auto" | "local";

export type PrintStatus = "queued" | "sent" | "failed";

export interface PrintJob {
  id: string;
  templateId: string | null;
  templateVersion: number | null;
  printerId: string;
  channel: PrintChannel;
  /** The bytes actually handed to the printer; a bitmap path stores its hash. */
  payload: string;
  dataSnapshot: string | null;
  copies: number;
  status: PrintStatus;
  error: string | null;
  operator: string | null;
  /** Set on a reprint, pointing at the job it repeats. */
  reprintOf: string | null;
  createdAt: string;
  finishedAt: string | null;
}

/** What the caller knows before the send starts. */
export interface NewPrintJob {
  printerId: string;
  payload: string;
  channel?: PrintChannel;
  templateId?: string | null;
  templateVersion?: number | null;
  dataSnapshot?: string | null;
  copies?: number;
  operator?: string | null;
  reprintOf?: string | null;
  status?: PrintStatus;
  error?: string | null;
}

export interface PrintJobFilter {
  /** ISO timestamps; inclusive on both ends. */
  from?: string;
  to?: string;
  printer?: string;
  status?: PrintStatus;
  operator?: string;
  /** Page size, 1..500. Defaults to 50. */
  limit?: number;
  offset?: number;
}

export interface PrintJobPage {
  jobs: PrintJob[];
  total: number;
  limit: number;
  offset: number;
}

interface PrintJobRow {
  id: string;
  template_id: string | null;
  template_ver: number | null;
  printer_id: string;
  channel: string;
  payload: string;
  data_snapshot: string | null;
  copies: number;
  status: string;
  error: string | null;
  operator: string | null;
  reprint_of: string | null;
  created_at: string;
  finished_at: string | null;
}

const COLUMNS =
  "id, template_id, template_ver, printer_id, channel, payload, data_snapshot, copies, status, error, operator, reprint_of, created_at, finished_at";

const MAX_LIMIT = 500;
const DEFAULT_LIMIT = 50;

const asJob = (row: PrintJobRow): PrintJob => ({
  id: row.id,
  templateId: row.template_id,
  templateVersion: row.template_ver,
  printerId: row.printer_id,
  channel: row.channel as PrintChannel,
  payload: row.payload,
  dataSnapshot: row.data_snapshot,
  copies: row.copies,
  status: row.status as PrintStatus,
  error: row.error,
  operator: row.operator,
  reprintOf: row.reprint_of,
  createdAt: row.created_at,
  finishedAt: row.finished_at,
});

const nowIso = () => new Date().toISOString();

/** Writes the job before the bytes go out, so a crash still leaves a trace. */
export function startJob(db: Db, job: NewPrintJob): PrintJob {
  const id = randomUUID();
  const createdAt = nowIso();
  db.prepare(
    `INSERT INTO print_jobs (id, template_id, template_ver, printer_id, channel, payload, data_snapshot, copies, status, error, operator, reprint_of, created_at, finished_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    job.templateId ?? null,
    job.templateVersion ?? null,
    job.printerId,
    job.channel ?? "auto",
    job.payload,
    job.dataSnapshot ?? null,
    job.copies ?? 1,
    job.status ?? "queued",
    job.error ?? null,
    job.operator ?? null,
    job.reprintOf ?? null,
    createdAt,
    job.status && job.status !== "queued" ? createdAt : null,
  );
  const made = getJob(db, id);
  if (!made) throw new Error("the print job vanished after insert");
  return made;
}

/** Closes a job with the outcome of the send. */
export function finishJob(db: Db, id: string, status: PrintStatus, error?: string): PrintJob | null {
  db.prepare("UPDATE print_jobs SET status = ?, error = ?, finished_at = ? WHERE id = ? AND finished_at IS NULL").run(
    status,
    error ?? null,
    nowIso(),
    id,
  );
  return getJob(db, id);
}

export function getJob(db: Db, id: string): PrintJob | null {
  const row = db.prepare(`SELECT ${COLUMNS} FROM print_jobs WHERE id = ?`).get(id) as PrintJobRow | undefined;
  return row ? asJob(row) : null;
}

/** The list behind the print-log panel; every filter is optional and ANDs. */
export function listJobs(db: Db, filter: PrintJobFilter = {}): PrintJobPage {
  const limit = Math.min(Math.max(1, filter.limit ?? DEFAULT_LIMIT), MAX_LIMIT);
  const offset = Math.max(0, filter.offset ?? 0);
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filter.from) {
    where.push("created_at >= ?");
    params.push(filter.from);
  }
  if (filter.to) {
    where.push("created_at <= ?");
    params.push(filter.to);
  }
  if (filter.printer) {
    where.push("printer_id = ?");
    params.push(filter.printer);
  }
  if (filter.status) {
    where.push("status = ?");
    params.push(filter.status);
  }
  if (filter.operator) {
    where.push("operator = ?");
    params.push(filter.operator);
  }
  const clause = where.length > 0 ? ` WHERE ${where.join(" AND ")}` : "";
  const total = (db.prepare(`SELECT count(*) AS n FROM print_jobs${clause}`).get(...params) as { n: number }).n;
  // rowid breaks ties inside one millisecond, so paging never repeats a row.
  const rows = db
    .prepare(`SELECT ${COLUMNS} FROM print_jobs${clause} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as unknown as PrintJobRow[];
  return { jobs: rows.map(asJob), total, limit, offset };
}

/** One line of the desktop shell's `print-audit.jsonl`. */
export interface LocalJobRow {
  /** Unix milliseconds. */
  ts: number;
  transport: string;
  target: string;
  bytes: number;
  result: string;
  attempts: number;
  durationMs: number;
  detail?: string;
  payloadPath?: string;
  /** `native` | `raw` | `gdi`, written by the shell since v0.11; rows from older
   *  builds lack it and fall back to the transport. */
  channel?: string;
}

/**
 * Copies desktop-only sends into the table so one query covers both sources.
 * The id is derived from the timestamp, so importing the same log twice is a
 * no-op instead of a duplicate row.
 */
export function importLocalJobs(db: Db, rows: readonly LocalJobRow[]): { imported: number; skipped: number } {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO print_jobs (id, template_id, template_ver, printer_id, channel, payload, data_snapshot, copies, status, error, operator, reprint_of, created_at, finished_at)
     VALUES (?, NULL, NULL, ?, ?, ?, NULL, 1, ?, ?, NULL, NULL, ?, ?)`,
  );
  let imported = 0;
  let skipped = 0;
  db.exec("BEGIN");
  try {
    for (const row of rows) {
      const createdAt = new Date(row.ts).toISOString();
      const finishedAt = new Date(row.ts + Math.max(0, row.durationMs)).toISOString();
      const payload = row.payloadPath ? `file:${row.payloadPath}` : `${row.bytes} bytes`;
      const status = row.result === "sent" ? "sent" : "failed";
      const error = row.result === "sent" ? null : (row.detail ?? row.result);
      const made = insert.run(
        `local-${row.ts}`,
        row.target,
        row.channel ?? (row.transport === "tcp" ? "raw" : "local"),
        payload,
        status,
        error,
        createdAt,
        finishedAt,
      );
      if (Number(made.changes) > 0) imported++;
      else skipped++;
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { imported, skipped };
}
