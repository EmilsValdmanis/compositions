const retryDelays = [250, 500, 1000, 2000, 2000, 2000];

function pause(ms: number, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

// Both browser → web and web → API reads can arrive while Railway is waking a service.
export async function startupFetch(...[input, init]: Parameters<typeof fetch>): Promise<Response> {
  const request = input instanceof Request ? input : undefined;
  if ((init?.method ?? request?.method ?? "GET") !== "GET") return fetch(input, init);

  const caller = init?.signal ?? request?.signal;
  const timeout = AbortSignal.timeout(15_000);
  const signal = caller ? AbortSignal.any([caller, timeout]) : timeout;
  const options = { ...init, signal };
  for (const delay of retryDelays) {
    try {
      const response = await fetch(input, options);
      if (![502, 503, 504].includes(response.status)) return response;
      await response.body?.cancel();
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
    }
    await pause(delay, signal);
  }
  return fetch(input, options);
}
