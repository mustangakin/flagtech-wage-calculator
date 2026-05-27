import type { Client, PayrollRow, TimeEntry, WeekSummary, Worker } from "./types";

/**
 * Resolve the effective worker rate for an entry, honoring overrides.
 */
export function effectiveWorkerRate(entry: TimeEntry, worker: Worker): number {
  return entry.worker_rate_override ?? worker.default_rate_usd ?? 0;
}

/**
 * Resolve the effective client rate for an entry, honoring overrides.
 */
export function effectiveClientRate(entry: TimeEntry, client: Client): number {
  return entry.client_rate_override ?? client.default_client_rate_usd ?? 0;
}

/**
 * Turn raw time entries into computed payroll rows.
 * Skips entries whose worker or client we don't have (orphan rows).
 * adminRateOverrides: worker_id → admin_rate_usd; when present, overrides the normal worker rate for that worker.
 */
export function buildPayrollRows(
  entries: TimeEntry[],
  workers: Worker[],
  clients: Client[],
  fxRate: number,
  adminRateOverrides?: Map<string, number>
): PayrollRow[] {
  const workersById = new Map(workers.map((w) => [w.id, w]));
  const clientsById = new Map(clients.map((c) => [c.id, c]));

  const rows: PayrollRow[] = [];
  for (const entry of entries) {
    const worker = workersById.get(entry.worker_id);
    const client = clientsById.get(entry.client_id);
    if (!worker || !client) continue;

    const adminOverride = adminRateOverrides?.get(entry.worker_id);
    const wRate = adminOverride ?? effectiveWorkerRate(entry, worker);
    const cRate = effectiveClientRate(entry, client);
    const wage_usd = entry.hours * wRate;
    const revenue_usd = entry.hours * cRate;
    const margin_usd = revenue_usd - wage_usd;
    const wage_ngn = wage_usd * (fxRate || 0);
    const margin_ngn = margin_usd * (fxRate || 0);

    rows.push({
      entry,
      worker,
      client,
      worker_rate_usd: wRate,
      client_rate_usd: cRate,
      worker_wage_usd: wage_usd,
      worker_wage_ngn: wage_ngn,
      client_revenue_usd: revenue_usd,
      margin_usd,
      margin_ngn,
    });
  }
  return rows;
}

/**
 * Aggregate payroll rows into a single weekly summary:
 *   - grand totals
 *   - per-worker totals
 *   - per-client totals
 */
export function summarizeWeek(rows: PayrollRow[]): WeekSummary {
  const perWorkerMap = new Map<string, WeekSummary["perWorker"][number]>();
  const perClientMap = new Map<string, WeekSummary["perClient"][number]>();

  let totalHours = 0;
  let totalWagesUsd = 0;
  let totalWagesNgn = 0;
  let totalRevenueUsd = 0;
  let totalMarginUsd = 0;
  let totalMarginNgn = 0;

  for (const r of rows) {
    totalHours += r.entry.hours;
    totalWagesUsd += r.worker_wage_usd;
    totalWagesNgn += r.worker_wage_ngn;
    totalRevenueUsd += r.client_revenue_usd;
    totalMarginUsd += r.margin_usd;
    totalMarginNgn += r.margin_ngn;

    const wKey = r.worker.id;
    const wExisting = perWorkerMap.get(wKey);
    if (wExisting) {
      wExisting.hours += r.entry.hours;
      wExisting.wagesUsd += r.worker_wage_usd;
      wExisting.wagesNgn += r.worker_wage_ngn;
    } else {
      perWorkerMap.set(wKey, {
        worker: r.worker,
        hours: r.entry.hours,
        wagesUsd: r.worker_wage_usd,
        wagesNgn: r.worker_wage_ngn,
      });
    }

    const cKey = r.client.id;
    const cExisting = perClientMap.get(cKey);
    if (cExisting) {
      cExisting.hours += r.entry.hours;
      cExisting.revenueUsd += r.client_revenue_usd;
      cExisting.wagesPaidOutUsd += r.worker_wage_usd;
      cExisting.marginUsd += r.margin_usd;
      cExisting.marginNgn += r.margin_ngn;
    } else {
      perClientMap.set(cKey, {
        client: r.client,
        hours: r.entry.hours,
        revenueUsd: r.client_revenue_usd,
        wagesPaidOutUsd: r.worker_wage_usd,
        marginUsd: r.margin_usd,
        marginNgn: r.margin_ngn,
      });
    }
  }

  // Sort: workers alphabetical, clients alphabetical
  const perWorker = Array.from(perWorkerMap.values()).sort((a, b) =>
    a.worker.name.localeCompare(b.worker.name)
  );
  const perClient = Array.from(perClientMap.values()).sort((a, b) =>
    a.client.name.localeCompare(b.client.name)
  );

  return {
    totalHours,
    totalWagesUsd,
    totalWagesNgn,
    totalRevenueUsd,
    totalMarginUsd,
    totalMarginNgn,
    perWorker,
    perClient,
  };
}
