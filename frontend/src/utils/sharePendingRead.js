/** Coalesce concurrent reads only. Never reuse a settled value across navigations or sessions. */
export function sharePendingRead(read) {
  const pending = new Map();
  return (scope) => {
    if (!scope) return read();
    const current = pending.get(scope);
    if (current) return current;
    const request = Promise.resolve().then(() => read());
    pending.set(scope, request);
    const clear = () => { if (pending.get(scope) === request) pending.delete(scope); };
    request.then(clear, clear);
    return request;
  };
}
