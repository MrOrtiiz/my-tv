var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.js
var MAX_BYTES = 32768;
var KEEP_MS = 12 * 3600 * 1e3;
var KEEPALIVE_MS = 25e3;
var TOPIC = /^[-_A-Za-z0-9]{1,64}$/;
var ID = /^[A-Za-z0-9]{12}$/;
function cors(h) {
  h = h || new Headers();
  h.set("Access-Control-Allow-Origin", "*");
  h.set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  h.set("Access-Control-Allow-Headers", "*");
  h.set("Access-Control-Expose-Headers", "*");
  return h;
}
__name(cors, "cors");
function json(obj, status) {
  const h = cors(new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" }));
  return new Response(JSON.stringify(obj) + "\n", { status: status || 200, headers: h });
}
__name(json, "json");
function prefixes(env) {
  return String(env.PREFIXES || "fmtv-,orti-").split(",").map(function(s) {
    return s.trim();
  }).filter(Boolean);
}
__name(prefixes, "prefixes");
function topicsOf(part, env) {
  const list = decodeURIComponent(part || "").split(",");
  const ok = prefixes(env);
  for (const t of list) {
    if (!TOPIC.test(t)) return null;
    if (!ok.some(function(p) {
      return t.indexOf(p) === 0;
    })) return null;
  }
  return list.length && list.length <= 8 ? list : null;
}
__name(topicsOf, "topicsOf");
var worker_default = {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
    const url = new URL(request.url);
    const parts = url.pathname.replace(/^\/+|\/+$/g, "").split("/");
    if (url.pathname === "/v1/health") return json({ healthy: true });
    if (url.pathname === "/" || url.pathname === "") {
      return new Response("O.R.T.I. rel\xE4: fungerar.\n", { headers: cors(new Headers({ "Content-Type": "text/plain; charset=utf-8" })) });
    }
    if (parts.length < 1 || parts.length > 2) return json({ error: "not found" }, 404);
    const topics = topicsOf(parts[0], env);
    if (!topics) return json({ error: "\xE4mnet \xE4r inte till\xE5tet h\xE4r" }, 404);
    const action = parts[1] || "";
    const hub = env.HUB.get(env.HUB.idFromName("hub"));
    const ip = request.headers.get("CF-Connecting-IP") || "";
    if (!action && (request.method === "POST" || request.method === "PUT")) {
      if (topics.length !== 1) return json({ error: "ett \xE4mne i taget" }, 400);
      if (url.searchParams.has("filename") || url.searchParams.has("attach")) return json({ error: "bilagor st\xF6ds inte" }, 400);
      const len = +(request.headers.get("Content-Length") || 0);
      if (len > MAX_BYTES) return json({ error: "meddelandet \xE4r f\xF6r stort" }, 413);
      const body = await request.text();
      if (new TextEncoder().encode(body).length > MAX_BYTES) return json({ error: "meddelandet \xE4r f\xF6r stort" }, 413);
      return hub.fetch("https://hub/publish", { method: "POST", body: JSON.stringify({
        topic: topics[0],
        message: body || url.searchParams.get("message") || "",
        cache: url.searchParams.get("cache") !== "no",
        ip
      }) });
    }
    if ((action === "publish" || action === "send" || action === "trigger") && request.method === "GET") {
      if (topics.length !== 1) return json({ error: "ett \xE4mne i taget" }, 400);
      const m = url.searchParams.get("message") || url.searchParams.get("m") || "triggered";
      if (new TextEncoder().encode(m).length > MAX_BYTES) return json({ error: "meddelandet \xE4r f\xF6r stort" }, 413);
      return hub.fetch("https://hub/publish", { method: "POST", body: JSON.stringify({
        topic: topics[0],
        message: m,
        cache: url.searchParams.get("cache") !== "no",
        ip
      }) });
    }
    if ((action === "sse" || action === "json") && request.method === "GET") {
      const q = new URLSearchParams({ t: topics.join(","), since: url.searchParams.get("since") || "", f: action });
      return hub.fetch("https://hub/subscribe?" + q.toString(), { signal: request.signal });
    }
    return json({ error: "not found" }, 404);
  }
};
function rid() {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  let s = "";
  for (let i = 0; i < 12; i++) s += abc[b[i] % abc.length];
  return s;
}
__name(rid, "rid");
function sinceOf(v) {
  if (!v) return null;
  if (v === "all") return { time: 0 };
  let m = /^(\d+)([smhd])$/.exec(v);
  if (m) return { time: Date.now() / 1e3 - +m[1] * { s: 1, m: 60, h: 3600, d: 86400 }[m[2]] };
  if (/^\d{9,11}$/.test(v)) return { time: +v };
  if (ID.test(v)) return { id: v };
  return null;
}
__name(sinceOf, "sinceOf");
var Hub = class {
  static {
    __name(this, "Hub");
  }
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.subs = /* @__PURE__ */ new Map();
    this.rate = /* @__PURE__ */ new Map();
    this.timer = null;
    this.sql.exec("CREATE TABLE IF NOT EXISTS m (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT, time INTEGER, topic TEXT, body TEXT)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS m_topic ON m (topic, seq)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS m_id ON m (id)");
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/publish") return this.publish(await request.json());
    if (url.pathname === "/subscribe") return this.subscribe(url, request);
    return json({ error: "not found" }, 404);
  }
  /** Högst 120 meddelanden per minut från samma adress (skydd mot en kod som gått i loop). */
  limited(ip) {
    if (!ip) return false;
    const now = Date.now(), r = this.rate.get(ip);
    if (!r || now - r.at > 6e4) {
      this.rate.set(ip, { n: 1, at: now });
      return false;
    }
    r.n++;
    return r.n > (+this.env.PER_MINUTE || 120);
  }
  publish(p) {
    if (this.limited(p.ip)) return json({ code: 42901, http: 429, error: "f\xF6r m\xE5nga meddelanden, v\xE4nta en minut" }, 429);
    const now = Math.floor(Date.now() / 1e3);
    const msg = { id: rid(), time: now, expires: now + KEEP_MS / 1e3, event: "message", topic: p.topic, message: String(p.message || "") };
    if (p.cache) {
      this.sql.exec("INSERT INTO m (id, time, topic, body) VALUES (?, ?, ?, ?)", msg.id, msg.time, msg.topic, msg.message);
      if (Math.random() < 0.02) this.sql.exec("DELETE FROM m WHERE time < ?", now - KEEP_MS / 1e3);
    }
    const set = this.subs.get(p.topic);
    if (set) for (const s of set) this.send(s, msg);
    return json(msg);
  }
  line(f, msg) {
    const data = JSON.stringify(msg);
    if (f === "json") return data + "\n";
    return msg.event === "message" ? "data: " + data + "\n\n" : "event: " + msg.event + "\ndata: " + data + "\n\n";
  }
  send(s, msg) {
    s.write(this.line(s.f, msg)).catch(() => this.drop(s));
  }
  drop(s) {
    if (s.gone) return;
    s.gone = true;
    for (const t of s.topics) {
      const set = this.subs.get(t);
      if (set) {
        set.delete(s);
        if (!set.size) this.subs.delete(t);
      }
    }
    try {
      s.close();
    } catch (e) {
    }
    if (!this.subs.size && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
  subscribe(url, request) {
    const topics = (url.searchParams.get("t") || "").split(",").filter(Boolean);
    const f = url.searchParams.get("f") === "json" ? "json" : "sse";
    const since = sinceOf(url.searchParams.get("since") || "");
    const ts = new TransformStream();
    const w = ts.writable.getWriter(), enc = new TextEncoder();
    const s = {
      f,
      topics,
      gone: false,
      write: /* @__PURE__ */ __name((text) => w.write(enc.encode(text)), "write"),
      close: /* @__PURE__ */ __name(() => w.close(), "close")
    };
    const now = Math.floor(Date.now() / 1e3);
    const first = [];
    if (since) {
      const marks = topics.map(() => "?").join(",");
      let rows = [];
      if (since.id) {
        const at = this.sql.exec("SELECT seq FROM m WHERE id = ?", since.id).toArray()[0];
        if (at) rows = this.sql.exec("SELECT id, time, topic, body FROM m WHERE seq > ? AND topic IN (" + marks + ") ORDER BY seq", at.seq, ...topics).toArray();
      } else {
        rows = this.sql.exec(
          "SELECT id, time, topic, body FROM m WHERE time >= ? AND time >= ? AND topic IN (" + marks + ") ORDER BY seq",
          Math.floor(since.time),
          now - KEEP_MS / 1e3,
          ...topics
        ).toArray();
      }
      for (const r of rows) first.push({ id: r.id, time: r.time, expires: r.time + KEEP_MS / 1e3, event: "message", topic: r.topic, message: r.body });
    }
    s.write(this.line(f, { id: rid(), time: now, event: "open", topic: topics.join(",") })).catch(() => this.drop(s));
    for (const m of first) this.send(s, m);
    for (const t of topics) {
      if (!this.subs.has(t)) this.subs.set(t, /* @__PURE__ */ new Set());
      this.subs.get(t).add(s);
    }
    if (request.signal) request.signal.addEventListener("abort", () => this.drop(s));
    if (!this.timer) {
      this.timer = setInterval(() => {
        const at = Math.floor(Date.now() / 1e3), seen = /* @__PURE__ */ new Set();
        for (const set of this.subs.values()) for (const x of set) {
          if (seen.has(x)) continue;
          seen.add(x);
          this.send(x, { id: rid(), time: at, event: "keepalive", topic: x.topics.join(",") });
        }
      }, KEEPALIVE_MS);
    }
    const h = cors(new Headers({
      "Content-Type": f === "json" ? "application/x-ndjson; charset=utf-8" : "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no"
    }));
    return new Response(ts.readable, { headers: h });
  }
};

// ../../../../../tmp/relaytest/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../../tmp/relaytest/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-aLdVq4/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../../../tmp/relaytest/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-aLdVq4/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  Hub,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
