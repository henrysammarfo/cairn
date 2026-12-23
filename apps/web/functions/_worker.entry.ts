import { handleApiRequest, type Env } from "./api/[[path]]";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return handleApiRequest(request, env);
    }
    if (!env.ASSETS) {
      return new Response("Static assets binding missing", { status: 500 });
    }
    const res = await env.ASSETS.fetch(request);
    if (res.status === 404 && request.method === "GET") {
      const accept = request.headers.get("Accept") || "";
      if (accept.includes("text/html") || !url.pathname.includes(".")) {
        const indexUrl = new URL("/index.html", url.origin);
        return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
      }
    }
    return res;
  },
};
