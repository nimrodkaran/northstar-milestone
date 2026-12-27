// Lightweight metadata proxy for Tier 2 automatic niche detection on mobile/web.
// Fetches only the <title> and <meta name="description"> / og:description of public URLs.

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
};

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (!h || !h.includes(".") || h === "localhost" || h.endsWith(".local")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  if (h.startsWith("[") || h.includes(":")) return true;
  return false;
}

function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  try {
    let rawUrl = "";
    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      rawUrl = String(body?.url || "").trim();
    } else {
      rawUrl = String(new URL(req.url).searchParams.get("url") || "").trim();
    }
    if (!rawUrl) {
      return new Response(JSON.stringify({ title: "", description: "" }), {
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }
    const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const parsed = new URL(normalized);
    if (!["http:", "https:"].includes(parsed.protocol) || isPrivateHost(parsed.hostname)) {
      return new Response(JSON.stringify({ title: "", description: "" }), {
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    let html = "";
    try {
      const resp = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36",
          "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        },
      });
      const ctype = (resp.headers.get("content-type") || "").toLowerCase();
      if (resp.ok && (!ctype || ctype.includes("html") || ctype.includes("xml"))) {
        const txt = await resp.text();
        html = txt.slice(0, 65536);
      }
    } finally {
      clearTimeout(timer);
    }

    const mTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = mTitle ? decodeHtml(mTitle[1]).slice(0, 300) : "";

    let description = "";
    const metaPats = [
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
    ];
    for (const pat of metaPats) {
      const m = html.match(pat);
      if (m && m[1]) {
        description = decodeHtml(m[1]).slice(0, 500);
        break;
      }
    }

    return new Response(JSON.stringify({ title, description }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (_err) {
    return new Response(JSON.stringify({ title: "", description: "" }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
