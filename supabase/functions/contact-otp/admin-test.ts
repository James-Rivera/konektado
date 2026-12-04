type AdminTestConfig = {
  code: string | undefined;
  enabled: boolean;
  hosted: boolean;
  url: string | undefined;
};

export function getLocalAdminTestCode({ code, enabled, hosted, url }: AdminTestConfig) {
  if (!enabled || hosted || !url) return null;

  const localGateways = new Set([
    'http://kong:8000',
    'http://supabase_kong_konektado:8000',
    'http://127.0.0.1:54321',
    'http://localhost:54321',
  ]);
  if (!localGateways.has(url.replace(/\/$/, ''))) return null;

  const normalizedCode = code?.trim() ?? '';
  return /^\d{6}$/.test(normalizedCode) ? normalizedCode : null;
}
