// TypeScript types that mirror the Supabase schema in supabase/schema.sql

export type UserRole = "super_admin" | "finance_admin" | "worker_admin" | "worker";

export type UserProfile = {
  id: string;
  role: UserRole;
  worker_id: string | null;
  display_name: string | null;
  admin_rate_usd: number | null;
  created_at: string;
  updated_at: string;
};

export type Worker = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  payment_method: string | null;
  bank_details: string | null;
  default_rate_usd: number;
  active: boolean;
  notes: string | null;
  created_at: string;
};

export type Client = {
  id: string;
  name: string;
  description: string | null;
  default_client_rate_usd: number;
  active: boolean;
  notes: string | null;
  created_at: string;
};

export type TimeEntry = {
  id: string;
  worker_id: string;
  client_id: string;
  week_starting: string;  // YYYY-MM-DD (Monday of the week)
  work_date: string;      // YYYY-MM-DD (the specific day worked)
  hours: number;
  worker_rate_override: number | null;
  client_rate_override: number | null;
  notes: string | null;
  start_time: string | null;  // "HH:MM"
  end_time: string | null;    // "HH:MM"
  created_at: string;
  updated_at: string;
};

export type WorkerAssignment = {
  id: string;
  worker_id: string;
  client_id: string;
  assigned_date: string;        // YYYY-MM-DD
  hours_assigned: number;
  assigned_by_id: string | null;
  status: "pending" | "completed" | "cancelled";
  notes: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields (present when fetched with worker/client info)
  worker_name?: string;
  client_name?: string;
};

export type FxRate = {
  id: string;
  week_starting: string;
  ngn_per_usd: number;
  created_at: string;
};

// Computed view of an entry once we know its worker + client
export type PayrollRow = {
  entry: TimeEntry;
  worker: Worker;
  client: Client;
  worker_rate_usd: number;
  client_rate_usd: number;
  worker_wage_usd: number;
  worker_wage_ngn: number;
  client_revenue_usd: number;
  margin_usd: number;
  margin_ngn: number;
};

export type WeekSummary = {
  totalHours: number;
  totalWagesUsd: number;
  totalWagesNgn: number;
  totalRevenueUsd: number;
  totalMarginUsd: number;
  totalMarginNgn: number;
  perWorker: Array<{
    worker: Worker;
    hours: number;
    wagesUsd: number;
    wagesNgn: number;
  }>;
  perClient: Array<{
    client: Client;
    hours: number;
    revenueUsd: number;
    wagesPaidOutUsd: number;
    marginUsd: number;
    marginNgn: number;
  }>;
};
