export class ApiError extends Error {}

export async function request<T>(path: string, init: { method?: string; json?: unknown; body?: Blob; keepalive?: boolean } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: init.method ?? 'GET',
      headers: init.json !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
      keepalive: init.keepalive,
    });
  } catch {
    throw new ApiError('서버에 연결할 수 없습니다. 콘티 서버가 켜져 있는지 확인해 주세요.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.error ?? `요청에 실패했습니다 (${response.status}).`);
  return data as T;
}

export const assetUrl = (id: string) => `/api/assets/${id}`;
export const uploadAsset = async (blob: Blob) => (await request<{ id: string }>('/assets', { method: 'POST', body: blob })).id;
