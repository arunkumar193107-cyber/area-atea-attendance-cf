const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "Pragma": "no-cache"
};

const KV_KEY = "area_atea_db_v1";

const DEFAULT_DB = {
  staffList: ["Aswitha", "Mohana", "Santhosh"],
  logs: [],
  backupLogs: [],
  staffStatusMap: {},
  shiftCfg: { start: "09:00", hours: "8" },
  salaryCfg: {}
};

function normalizeDb(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    staffList: Array.isArray(src.staffList) ? src.staffList : DEFAULT_DB.staffList,
    logs: Array.isArray(src.logs) ? src.logs : [],
    backupLogs: Array.isArray(src.backupLogs) ? src.backupLogs : [],
    staffStatusMap:
      src.staffStatusMap && typeof src.staffStatusMap === "object"
        ? src.staffStatusMap
        : {},
    shiftCfg:
      src.shiftCfg && typeof src.shiftCfg === "object"
        ? src.shiftCfg
        : DEFAULT_DB.shiftCfg,
    salaryCfg:
      src.salaryCfg && typeof src.salaryCfg === "object"
        ? src.salaryCfg
        : {}
  };
}

function mergeById(primaryList, secondaryList, idKey) {
  const map = new Map();
  for (const item of Array.isArray(secondaryList) ? secondaryList : []) {
    if (item && item[idKey]) map.set(String(item[idKey]), item);
  }
  for (const item of Array.isArray(primaryList) ? primaryList : []) {
    if (item && item[idKey]) map.set(String(item[idKey]), item);
  }
  return Array.from(map.values());
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/data") {
      const kv = env.ATTENDANCE_KV;
      if (!kv) {
        return new Response(
          JSON.stringify({ error: "ATTENDANCE_KV binding missing" }),
          { status: 500, headers: JSON_HEADERS }
        );
      }

      if (request.method === "GET") {
        const stored = await kv.get(KV_KEY, { type: "json" });
        const db = normalizeDb(stored);
        return new Response(JSON.stringify(db), {
          status: 200,
          headers: JSON_HEADERS
        });
      }

      if (request.method === "POST") {
        let incoming = {};
        try {
          incoming = await request.json();
        } catch {
          return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
            status: 400,
            headers: JSON_HEADERS
          });
        }

        const existing = normalizeDb(await kv.get(KV_KEY, { type: "json" }));

        const mergedStaff = Array.from(
          new Set([
            ...(Array.isArray(incoming.staffList) ? incoming.staffList : existing.staffList)
          ])
        );

        const logs = Array.isArray(incoming.logs) ? incoming.logs : existing.logs;

        // Preserve backup entries across devices; if client sends backupLogs, merge by backupId
        // and keep newest first so deleted/updated rows are never dropped.
        const incomingBackups = Array.isArray(incoming.backupLogs)
          ? incoming.backupLogs
          : [];
        const backupLogs = Array.isArray(incoming.backupLogs)
          ? mergeById(incomingBackups, existing.backupLogs, "backupId").sort((a, b) =>
              String(b.timestamp || "").localeCompare(String(a.timestamp || ""))
            )
          : existing.backupLogs;

        const nextDb = normalizeDb({
          staffList: mergedStaff,
          logs,
          backupLogs,
          staffStatusMap: {
            ...existing.staffStatusMap,
            ...(incoming.staffStatusMap && typeof incoming.staffStatusMap === "object"
              ? incoming.staffStatusMap
              : {})
          },
          shiftCfg:
            incoming.shiftCfg && typeof incoming.shiftCfg === "object"
              ? incoming.shiftCfg
              : existing.shiftCfg,
          salaryCfg: {
            ...existing.salaryCfg,
            ...(incoming.salaryCfg && typeof incoming.salaryCfg === "object"
              ? incoming.salaryCfg
              : {})
          }
        });

        await kv.put(KV_KEY, JSON.stringify(nextDb));

        return new Response(
          JSON.stringify({
            ok: true,
            backupSaved: true,
            logsCount: nextDb.logs.length,
            backupCount: nextDb.backupLogs.length
          }),
          { status: 200, headers: JSON_HEADERS }
        );
      }

      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: JSON_HEADERS
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not found", { status: 404 });
  }
};
