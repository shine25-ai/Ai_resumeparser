import { BASE_URL, apiFetch } from "./Api";

export type CustomReportDimension =
  | "stage"
  | "source"
  | "department"
  | "job"
  | "recruiter"
  | "month";

export type CustomReportMetric = "applications" | "hires" | "interviews";

export interface CustomReportFilters {
  department?: string;
  job_id?: string;
  recruiter_id?: string;
}

export interface CustomReportRequest {
  dimension: CustomReportDimension;
  metric: CustomReportMetric;
  date_from?: string;
  date_to?: string;
  filters?: CustomReportFilters;
}

export interface CustomReportRow {
  label: string;
  value: number;
}

export interface CustomReportResult {
  dimension: CustomReportDimension;
  metric: CustomReportMetric;
  date_from: string;
  date_to: string;
  rows: CustomReportRow[];
  total: number;
}

export interface SavedReport {
  id: string;
  company_id: string;
  name: string;
  config: CustomReportRequest;
  created_by?: { id?: string; name?: string };
  created_at: string;
}

const parseJson = async <T,>(res: Response, fallback: string): Promise<T> => {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.detail || json?.message || fallback);
  }
  return (json?.data ?? json) as T;
};

export async function runCustomReport(payload: CustomReportRequest): Promise<CustomReportResult> {
  const res = await apiFetch(`${BASE_URL}/analytics/custom-report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJson<CustomReportResult>(res, "Failed to run custom report");
}

export async function listSavedReports(): Promise<SavedReport[]> {
  const res = await apiFetch(`${BASE_URL}/analytics/saved-reports`);
  return parseJson<SavedReport[]>(res, "Failed to load saved reports");
}

export async function saveCustomReport(
  name: string,
  config: CustomReportRequest,
): Promise<SavedReport> {
  const res = await apiFetch(`${BASE_URL}/analytics/saved-reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, config }),
  });
  return parseJson<SavedReport>(res, "Failed to save report");
}

export async function deleteSavedReport(reportId: string): Promise<{ deleted: boolean }> {
  const res = await apiFetch(`${BASE_URL}/analytics/saved-reports/${encodeURIComponent(reportId)}`, {
    method: "DELETE",
  });
  return parseJson<{ deleted: boolean }>(res, "Failed to delete saved report");
}
