const DATA_KEY = "area_atea_db_v1";

const DEFAULT_DB = {
  staffList: ["Aswitha", "Mohana", "Santhosh"],
  logs: [],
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
        return jsonResponse(stored || DEFAULT_DB);
      }

      if (request.method === "POST") {
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ error: "Invalid JSON body" }, 400);
        }

        const payload = {
          staffList: Array.isArray(body.staffList) ? body.staffList : DEFAULT_DB.staffList,
          logs: Array.isArray(body.logs) ? body.logs : [],
          staffStatusMap: body.staffStatusMap && typeof body.staffStatusMap === "object" ? body.staffStatusMap : {},
          shiftCfg: body.shiftCfg && typeof body.shiftCfg === "object" ? body.shiftCfg : DEFAULT_DB.shiftCfg,
          salaryCfg: body.salaryCfg && typeof body.salaryCfg === "object" ? body.salaryCfg : {}
        };

        await env.ATTENDANCE_KV.put(DATA_KEY, JSON.stringify(payload));
        return jsonResponse({ ok: true });
      }

      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    return env.ASSETS.fetch(request);
  }
};
