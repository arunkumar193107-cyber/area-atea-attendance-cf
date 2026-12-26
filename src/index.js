const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "Pragma": "no-cache"
};

const KV_KEY = "area_atea_db_v1";

const DEFAULT_DB = {
  revision: 0,
  updatedAt: "",
  staffList: ["Aswitha", "Mohana", "Santhosh"],
  logs: [],
  backupLogs: [],
  deletedLogIds: [],
  deletedBackupIds: [],
  staffStatusMap: {},
  shiftCfg: { start: "09:00", hours: "8" },
  salaryCfg: {}
};

function normalizeDb(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    revision: Number(src.revision) || 0,
    updatedAt: typeof src.updatedAt === "string" ? src.updatedAt : "",
    staffList: Array.isArray(src.staffList) ? src.staffList : DEFAULT_DB.staffList,
    logs: Array.isArray(src.logs) ? src.logs : [],
    backupLogs: Array.isArray(src.backupLogs) ? src.backupLogs : [],
    deletedLogIds: Array.isArray(src.deletedLogIds) ? src.deletedLogIds.slice(-500) : [],
    deletedBackupIds: Array.isArray(src.deletedBackupIds) ? src.deletedBackupIds.slice(-500) : [],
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

function mergeByIdWithTombstones(primary, secondary, tombstones, idKey) {
  const dead = new Set((tombstones || []).map(String));
  const map = new Map();
  for (const item of Array.isArray(secondary) ? secondary : []) {
    if (!item || !item[idKey]) continue;
    const id = String(item[idKey]);
    if (!dead.has(id)) map.set(id, item);
  }
  for (const item of Array.isArray(primary) ? primary : []) {
    if (!item || !item[idKey]) continue;
    const id = String(item[idKey]);
    if (!dead.has(id)) map.set(id, item);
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
        return new Response(JSON.stringify(normalizeDb(stored)), {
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

        const mergedDeletedLogs = Array.from(
          new Set([
            ...existing.deletedLogIds,
            ...(Array.isArray(incoming.deletedLogIds) ? incoming.deletedLogIds : [])
          ])
        ).slice(-500);

        const mergedDeletedBackups = Array.from(
          new Set([
            ...existing.deletedBackupIds,
            ...(Array.isArray(incoming.deletedBackupIds) ? incoming.deletedBackupIds : [])
          ])
        ).slice(-500);

        const mergedStaff = Array.from(
          new Set([
            ...(Array.isArray(incoming.staffList) ? incoming.staffList : existing.staffList)
          ])
        );

        const logs = mergeByIdWithTombstones(
          Array.isArray(incoming.logs) ? incoming.logs : [],
          existing.logs,
          mergedDeletedLogs,
          "id"
        );

        const backupLogs = mergeByIdWithTombstones(
          Array.isArray(incoming.backupLogs) ? incoming.backupLogs : [],
          existing.backupLogs,
          mergedDeletedBackups,
          "backupId"
        ).sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));

        const nextDb = normalizeDb({
          revision: existing.revision + 1,
          updatedAt: new Date().toISOString(),
          staffList: mergedStaff,
          logs,
          backupLogs,
          deletedLogIds: mergedDeletedLogs,
          deletedBackupIds: mergedDeletedBackups,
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
            revision: nextDb.revision,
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
