// AI生成のように数十秒〜数分かかるAPIで、1本のHTTP通信が無音のまま長時間続くと、
// モバイル回線や途中の経路で通信が黙って切れ、端末側は応答を待ち続けてしまう。
// クライアントが Accept: application/x-ndjson を付けてきたときだけ、処理中も
// 定期的に ping 行を流し、最後に元のJSONレスポンスを result 行として返す。
// 付けていないクライアントには従来どおり通常のJSONレスポンスを返す。

export const HEARTBEAT_CONTENT_TYPE = 'application/x-ndjson';

export type HeartbeatLine =
  | { type: 'open'; pad?: string }
  | { type: 'ping' }
  | { type: 'result'; status: number; body: unknown };

export function wantsHeartbeat(req: Request): boolean {
  return (req.headers.get('accept') || '').includes(HEARTBEAT_CONTENT_TYPE);
}

export function withHeartbeat(work: Promise<Response>, intervalMs = 10_000): Response {
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (line: HeartbeatLine) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
        } catch {
          closed = true;
        }
      };
      // Safari/WebKit は最初の1KBが届くまでストリームを溜め込むため、先頭を1KB以上にする。
      send({ type: 'open', pad: ' '.repeat(1024) });
      timer = setInterval(() => send({ type: 'ping' }), intervalMs);
      work
        .then(async (response) => {
          const text = await response.text();
          let body: unknown;
          try {
            body = JSON.parse(text);
          } catch {
            body = {};
          }
          send({ type: 'result', status: response.status, body });
        })
        .catch((error: unknown) => {
          console.error('[HEARTBEAT] handler failed', error);
          send({ type: 'result', status: 500, body: {} });
        })
        .finally(() => {
          clearInterval(timer);
          if (closed) return;
          closed = true;
          try {
            controller.close();
          } catch {
            // クライアントが既に切断している
          }
        });
    },
    cancel() {
      closed = true;
      clearInterval(timer);
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': `${HEARTBEAT_CONTENT_TYPE}; charset=utf-8`,
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
