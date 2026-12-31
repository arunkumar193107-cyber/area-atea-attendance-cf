const DATA_KEY = "area_atea_db_v1";

const DEFAULT_DB = {
  staffList: ["Aswitha", "Mohana", "Santhosh"],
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

        const payload = {
          staffList: Array.isArray(body.staffList)
            ? body.staffList
            : Array.isArray(existing.staffList)
              ? existing.staffList
              : DEFAULT_DB.staffList,
          splitShiftMap:
            body.splitShiftMap && typeof body.splitShiftMap === "object"
              ? body.splitShiftMap
              : existing.splitShiftMap && typeof existing.splitShiftMap === "object"
                ? existing.splitShiftMap
                : {},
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
