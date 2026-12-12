import { HEARTBEAT_CONTENT_TYPE, type HeartbeatLine } from './heartbeatResponse';

export type HeartbeatFetchResult<T> = { ok: boolean; status: number; data: T };

/**
 * withHeartbeat() を使うAPIへ POST し、最終的なJSONを返す。
 * ping が一定時間途絶えたら通信が切れたとみなし、TimeoutError で打ち切る。
 * 途中経路がストリームを溜め込む環境でも誤って打ち切らないよう、無通信判定は
 * 最初の行が届いてから始める(届かない場合は呼び出し側の全体タイムアウトに任せる)。
 */
export async function fetchJsonWithHeartbeat<T = Record<string, unknown>>(
  url: string,
  init: Omit<RequestInit, 'signal'> & { signal: AbortSignal },
  idleTimeoutMs = 35_000,
): Promise<HeartbeatFetchResult<T>> {
  const outer = init.signal;
  const controller = new AbortController();
  const forwardAbort = () => controller.abort(outer.reason);
  if (outer.aborted) forwardAbort();
  else outer.addEventListener('abort', forwardAbort, { once: true });
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const armIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(
      () => controller.abort(new DOMException('Connection went silent', 'TimeoutError')),
      idleTimeoutMs,
    );
  };

  try {
    const headers = new Headers(init.headers);
    headers.set('Accept', `${HEARTBEAT_CONTENT_TYPE}, application/json`);
    const res = await fetch(url, { ...init, headers, signal: controller.signal });

    if (!(res.headers.get('content-type') || '').includes(HEARTBEAT_CONTENT_TYPE) || !res.body) {
      const data = await res.json() as T;
      return { ok: res.ok, status: res.status, data };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        armIdle();
        buffer += decoder.decode(value, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          const raw = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!raw) continue;
          const line = JSON.parse(raw) as HeartbeatLine;
          if (line.type === 'result') {
            const data = (line.body && typeof line.body === 'object' ? line.body : {}) as T;
            return { ok: line.status >= 200 && line.status < 300, status: line.status, data };
          }
        }
      }
    } catch (error) {
      if (controller.signal.aborted) throw controller.signal.reason;
      throw error;
    } finally {
      reader.cancel().catch(() => {});
    }
    // 結果行が届く前に通信が閉じられた: 途中で切断されたとみなす。
    throw new DOMException('Connection closed before the result arrived', 'TimeoutError');
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    throw error;
  } finally {
    clearTimeout(idleTimer);
    outer.removeEventListener('abort', forwardAbort);
  }
}

export function isTimeoutError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'TimeoutError';
}
