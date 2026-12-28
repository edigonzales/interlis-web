import { CompilerClient } from "./compiler-client.js";

export const apiVersion = 1;
let current;
// The client restores open sessions on a fatal worker error. Handles and
// snapshots from the previous generation must never escape into a new one.
function runtime() {
  if (current) return current;
  const state = { leases: new Map(), ready: false };
  state.client = new CompilerClient({
    maxQueuedRequests: 64,
    startupTimeoutMs: 15000,
    onFailure() {
      if (!state.ready && current === state) {
        current = undefined;
        queueMicrotask(() => state.client.dispose());
      }
    },
    onRestored(pairs) {
      for (const { previous, current: handle } of pairs) {
        const lease = state.leases.get(previous.id);
        state.leases.delete(previous.id);
        if (!lease || lease.closed) {
          void state.client.closeSession(handle).catch(() => {});
        } else {
          lease.handle = handle;
          state.leases.set(handle.id, lease);
        }
      }
    },
  });
  current = state;
  return state;
}

// Cooperative cancellation between operations. Aborting an active synchronous
// compile via the raw client would restart the worker for unrelated consumers.
export async function withSession({ sources, signal }, callback) {
  signal?.throwIfAborted();
  const state = runtime(),
    client = state.client;
  // The host rejects new requests submitted during recovery once it has
  // restored the open sessions. Only retry opening a fresh session.
  const handle = await client.openSession({ sources }).catch(error => {
    if (error.code !== "WORKER_RESTARTED") throw error;
    signal?.throwIfAborted();
    return client.openSession({ sources });
  });
  state.ready = true;
  const lease = { handle, closed: false };
  state.leases.set(handle.id, lease);
  let tail = Promise.resolve();
  function operation(fn) {
    const task = tail.then(async () => {
      if (lease.closed) throw Error("Session closed");
      signal?.throwIfAborted();
      const active = lease.handle;
      const result = await fn(active);
      signal?.throwIfAborted();
      if (active !== lease.handle)
        throw Error("Session restored; repeat query");
      return result;
    });
    tail = task.catch(() => {});
    return task;
  }
  const session = Object.freeze({
    compile: ({ roots }) =>
      operation((h) =>
        client.compile(h, {
          roots,
          expectedWorkspaceRevision: client.state(h).workspaceRevision,
        }),
      ),
    diagram: (schemaId) => operation((h) => client.diagram(h, { schemaId })),
    query: (request) => operation((h) => client.query(h, request)),
    update: (request) => operation((h) => client.updateSource(h, request)),
    release: (id) => operation((h) => client.releaseSnapshot(h, id)),
  });
  try {
    signal?.throwIfAborted();
    return await callback(session);
  } finally {
    await tail;
    lease.closed = true;
    state.leases.delete(lease.handle.id);
    await client.closeSession(lease.handle).catch(() => {});
  }
}
addEventListener("pagehide", (event) => {
  if (event.persisted) return;
  const old = current;
  current = undefined;
  void old?.client.dispose();
});
