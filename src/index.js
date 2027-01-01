const DATA_KEY = "area_atea_db_v1";

const DEFAULT_DB = {
  staffList: ["Aswitha", "Mohana", "Santhosh"],
  deletedStaff: [],
  splitShiftMap: {},
  logs: [],
  backupLogs: [],
  staffStatusMap: {},
  shiftCfg: { start: "09:00", hours: "8" },
  salaryCfg: {}
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isApi =
      url.pathname === "/api/data" || url.pathname === "/.netlify/functions/data";

    if (isApi) {
      if (request.method === "GET") {
        const stored = await env.ATTENDANCE_KV.get(DATA_KEY, { type: "json" });
        return jsonResponse({ ...DEFAULT_DB, ...(stored || {}) });
      }

      if (request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ error: "Invalid JSON body" }, 400);
        }

        const existing = (await env.ATTENDANCE_KV.get(DATA_KEY, { type: "json" })) || {};

        const deletedStaffSet = new Set([
          ...(Array.isArray(existing.deletedStaff) ? existing.deletedStaff : []),
          ...(Array.isArray(body.deletedStaff) ? body.deletedStaff : [])
        ].map((s) => String(s).toLowerCase()));

        const baseStaff = Array.isArray(body.staffList)
          ? body.staffList
          : Array.isArray(existing.staffList)
            ? existing.staffList
            : DEFAULT_DB.staffList;

        const mergedStaff = Array.from(
          new Map(
            baseStaff
              .filter((s) => s && !deletedStaffSet.has(String(s).toLowerCase()))
              .map((s) => [String(s).toLowerCase(), String(s)])
          ).values()
        );

        const splitMap = {
          ...(existing.splitShiftMap && typeof existing.splitShiftMap === "object" ? existing.splitShiftMap : {}),
          ...(body.splitShiftMap && typeof body.splitShiftMap === "object" ? body.splitShiftMap : {})
        };
        for (const key of Object.keys(splitMap)) {
          if (deletedStaffSet.has(String(key).toLowerCase())) {
            delete splitMap[key];
          }
        }

        const payload = {
          staffList: mergedStaff,
          deletedStaff: Array.from(deletedStaffSet),
          splitShiftMap: splitMap,
          logs: Array.isArray(body.logs)
            ? body.logs
            : Array.isArray(existing.logs)
              ? existing.logs
              : [],
          backupLogs: Array.isArray(body.backupLogs)
            ? body.backupLogs
            : Array.isArray(existing.backupLogs)
              ? existing.backupLogs
              : [],
          staffStatusMap:
            body.staffStatusMap && typeof body.staffStatusMap === "object"
              ? body.staffStatusMap
              : existing.staffStatusMap && typeof existing.staffStatusMap === "object"
                ? existing.staffStatusMap
                : {},
          shiftCfg:
            body.shiftCfg && typeof body.shiftCfg === "object"
              ? body.shiftCfg
              : existing.shiftCfg && typeof existing.shiftCfg === "object"
                ? existing.shiftCfg
                : DEFAULT_DB.shiftCfg,
          salaryCfg:
            body.salaryCfg && typeof body.salaryCfg === "object"
              ? body.salaryCfg
              : existing.salaryCfg && typeof existing.salaryCfg === "object"
                ? existing.salaryCfg
                : {}
        };

        await env.ATTENDANCE_KV.put(DATA_KEY, JSON.stringify(payload));
        return jsonResponse({ ok: true });
      }

      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    return env.ASSETS.fetch(request);
  }
};
