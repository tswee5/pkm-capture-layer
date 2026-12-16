// A tiny in-memory stand-in for the Supabase client: enough of the query
// builder for lib/*.ts, so saving rules can be tested without a database.

type Row = Record<string, unknown>;

export function fakeSupabase(tables: Record<string, Row[]>) {
  const from = (name: string) => {
    const table = (tables[name] ??= []);
    const tests: ((r: Row) => boolean)[] = [];
    let action: "select" | "update" | "delete" | "insert" = "select";
    let payload: Row | Row[] = {};
    let one = false;

    const run = () => {
      if (action === "insert") {
        const rows = [payload].flat().map((r) => ({ id: crypto.randomUUID(), ...r }));
        if (rows.some((r) => table.some((t) => t.id === r.id))) {
          return { data: null, error: { code: "23505", message: "duplicate key" } };
        }
        table.push(...rows);
        return { data: one ? rows[0] : rows, error: null };
      }
      const hits = table.filter((r) => tests.every((t) => t(r)));
      if (action === "update") hits.forEach((r) => Object.assign(r, payload));
      if (action === "delete") tables[name] = table.filter((r) => !hits.includes(r));
      return { data: one ? (hits[0] ? { ...hits[0] } : null) : hits.map((r) => ({ ...r })), error: null };
    };
    const where = (test: (r: Row) => boolean) => {
      tests.push(test);
      return query;
    };
    const query = {
      select: () => query,
      order: () => query,
      limit: () => query,
      eq: (k: string, v: unknown) => where((r) => r[k] === v),
      is: (k: string, v: unknown) => where((r) => (r[k] ?? null) === v),
      not: (k: string, _op: string, v: unknown) => where((r) => (r[k] ?? null) !== v),
      update: (p: Row) => ((action = "update"), (payload = p), query),
      insert: (p: Row | Row[]) => ((action = "insert"), (payload = p), query),
      upsert: (p: Row | Row[]) => ((action = "insert"), (payload = p), query),
      delete: () => ((action = "delete"), query),
      single: () => ((one = true), query),
      maybeSingle: () => ((one = true), query),
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve().then(run).then(resolve, reject),
    };
    return query;
  };
  return { from, tables };
}
