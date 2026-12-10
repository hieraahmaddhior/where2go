import { getCloudflareContext } from "@opennextjs/cloudflare";

// A thin layer over the D1 binding with the execute/batch shape the queries use.
// The schema lives in migrations/ and only ever moves forward: no code path drops data.

export type Arg = string | number | null;
export type Statement = string | { sql: string; args?: Arg[] };
export type Row = Record<string, unknown>;
export type Result = { rows: Row[]; rowsAffected: number; lastInsertRowid: number };

function prepare(d1: D1Database, statement: Statement): D1PreparedStatement {
  const { sql, args = [] } = typeof statement === "string" ? { sql: statement } : statement;
  return d1.prepare(sql).bind(...args);
}

function toResult(result: D1Result<Row>): Result {
  return { rows: result.results ?? [], rowsAffected: result.meta.changes, lastInsertRowid: result.meta.last_row_id };
}

export function db() {
  const d1 = getCloudflareContext().env.DB;
  return {
    execute: async (statement: Statement) => toResult(await prepare(d1, statement).all<Row>()),
    // D1 runs a batch as one transaction.
    batch: async (statements: Statement[]) =>
      (await d1.batch<Row>(statements.map((s) => prepare(d1, s)))).map(toResult),
  };
}
