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

function extractBrandName(rawUrl: string, siteName: string, title: string): string {
  let hostSlug = "";
  try {
    const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const host = new URL(normalized).hostname.toLowerCase().replace(/^www\./, "");
    hostSlug = (host.split(".")[0] || "").replace(/[^a-z0-9]/g, "");
  } catch (_e) {}

  const badNames = new Set([
    "home", "homepage", "home page", "welcome", "index", "store", "shop",
    "online store", "just a moment", "attention required", "access denied",
    "403 forbidden", "404 not found", "loading", "coming soon",
  ]);
  const cleanCandidate = (raw: string): string => {
    let s = String(raw || "").trim();
    if (!s) return "";
    // Remove leading "Welcome to " / "Buy " / "Shop "
    s = s.replace(/^(welcome to|official site of|official store of|official website of)\s+/i, "").trim();
    // Trim trailing separators & taglines: "Brand | Tagline", "Brand - Tagline"
    s = s.split(/\s*(?:\||–|—|·|•|::|\s+-\s+|\s*:\s+)/)[0].trim();
    // Remove wrapping quotes
    s = s.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
    if (!s || s.length < 2 || s.length > 48) return "";
    if (badNames.has(s.toLowerCase())) return "";
    if (/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(s.replace(/^https?:\/\//i, "").replace(/\/.*$/, ""))) return "";
    if (s === s.toLowerCase() && /[a-z]/.test(s)) {
      s = s.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
    }
    return s;
  };
  const matchesDomain = (cand: string): boolean => {
    if (!hostSlug) return true;
    const cSlug = cand.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!cSlug) return false;
    if (cSlug === hostSlug || cSlug.includes(hostSlug) || hostSlug.includes(cSlug)) return true;
    // Check if the first word of the candidate appears inside the domain slug
    const firstWord = (cand.toLowerCase().split(/\s+/)[0] || "").replace(/[^a-z0-9]/g, "");
    if (firstWord.length >= 3 && hostSlug.includes(firstWord)) return true;
    return false;
  };

  const sn = cleanCandidate(siteName);
  if (sn && matchesDomain(sn)) return sn;
  const ti = cleanCandidate(title);
  if (ti && matchesDomain(ti)) return ti;
  return "";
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
        html = txt.slice(0, 2621440);
      }
    } finally {
      clearTimeout(timer);
    }

    const detectFooterForm = (rawHtml: string): boolean | null => {
      if (!rawHtml) return null;
      const hasEmailSignup = (snippet: string): boolean => {
        if (!snippet) return false;
        if (/<input[^>]+type=["']email["']/i.test(snippet)) return true;
        if (/<input[^>]+(?:name|id|placeholder|aria-label)=["'][^"']*(?:email|e-mail|newsletter|subscribe)[^"']*["']/i.test(snippet)) return true;
        if (/(?:klaviyo-form-|omnisend-embedded|mc_embed_signup|shopify-forms|data-testid=["'][^"']*newsletter)/i.test(snippet)) return true;
        const forms = snippet.match(/<form\b[\s\S]*?<\/form>/gi) || [];
        for (const f of forms) {
          if (/action=["'][^"']*\/(?:search|login|account|cart|checkout)/i.test(f)) continue;
          if (/(?:newsletter|subscribe|customer_posted|klaviyo|omnisend|mailchimp|signup|sign-up|contact\[email\]|contact_email)/i.test(f)) return true;
        }
        return false;
      };
      const footers = rawHtml.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi);
      if (footers && footers.length) {
        if (hasEmailSignup(footers.join("\n"))) return true;
        // Also check the band immediately above the last <footer> (common for newsletter sections outside <footer>)
        const footerIdx = rawHtml.search(/<footer\b/i);
        if (footerIdx > 0) {
          const preFooter = rawHtml.slice(Math.max(0, footerIdx - 35000), footerIdx);
          if (hasEmailSignup(preFooter)) return true;
        }
        return false;
      }
      // Fallback: no <footer> tag — inspect the tail of the document
      const tail = rawHtml.slice(Math.max(0, rawHtml.length - 50000));
      if (hasEmailSignup(tail)) return true;
      return null;
    };

    const detectEsp = (rawHtml: string): string => {
      if (!rawHtml) return "";
      const sigs: Array<[string, RegExp]> = [
        ["Klaviyo", /klaviyo\.com|static\.klaviyo|_learnq/i],
        ["Omnisend", /omnisend\.com|omnisnippet/i],
        ["Mailchimp", /chimpstatic\.com|list-manage\.com|mailchimp\.com/i],
        ["GoSquared", /gosquared\.com|d1l6p2sc9645hc\.cloudfront\.net/i],
        ["Brevo", /brevo\.com|sibautomation\.com|sendinblue\.com/i],
        ["Privy", /privy\.com|widget\.privy/i],
        ["Attentive", /attn\.tv|attentivemobile\.com/i],
        ["Postscript", /postscript\.io|sdk\.postscript/i],
        ["Yotpo", /smsbump|yotpo\.com\/email/i],
        ["HubSpot", /hs-scripts\.com|hsforms\.net|hbspt\.forms/i],
        ["ActiveCampaign", /trackcmp\.net|activehosted\.com|activecampaign\.com/i],
        ["MailerLite", /mailerlite\.com|assets\.mlcdn\.com/i],
        ["Kit", /convertkit\.com|ck\.page/i],
        ["Drip", /getdrip\.com|_dcq/i],
        ["Flodesk", /flodesk\.com/i],
        ["Sender", /cdn\.sender\.net/i],
        ["Campaign Monitor", /createsend\.com|campaignmonitor\.com/i],
        ["Constant Contact", /constantcontact\.com|ctctcdn\.com/i],
        ["Justuno", /justuno\.com/i],
        ["Wisepops", /wisepops\.net|wisepops\.com/i],
        ["OptiMonk", /optimonk\.com/i],
        ["Sleeknote", /sleeknote\.com/i],
        ["OptinMonster", /optinmonster\.com|omappapi\.com/i],
        ["Poptin", /poptin\.com/i],
        ["MoEngage", /moengage\.com/i],
        ["WebEngage", /webengage\.com/i],
        ["CleverTap", /clevertap\.com|wzrkt\.com/i],
        ["Wigzo", /wigzo\.com|wigzopush/i],
        ["PushOwl", /pushowl\.com/i],
        ["Shopify Forms", /forms\.shopifycdn\.com|shopify-forms/i],
        ["GoKwik", /gokwik\.co|kwikengage|kwikpass/i],
        ["BiteSpeed", /bitespeed\.co/i],
        ["LimeChat", /limechat\.ai/i],
        ["Interakt", /interakt\.shop|interakt\.ai/i],
        ["Wati", /wati\.io|clare\.ai/i],
        ["Bik", /bik\.ai|bikayi\.com/i],
        ["QuickReply", /quickreply\.ai/i],
        ["AiSensy", /aisensy\.com/i],
        ["Spur", /spurnow\.com|spur-app/i],
        ["Zoko", /zoko\.io/i],
        ["DelightChat", /delightchat\.io/i],
        ["DoubleTick", /doubletick\.io/i],
        ["Contlo", /contlo\.com/i],
        ["Gupshup", /gupshup\.io/i],
        ["Shiprocket Engage", /shiprocket\.co\/engage|engage\.shiprocket/i],
        ["Emarsys", /emarsys\.net|emarsys\.com|scarabresearch\.com/i],
        ["Braze", /braze\.com|appboycdn\.com/i],
        ["Iterable", /iterable\.com/i],
        ["Dotdigital", /dotdigital\.com|dotmailer\.com|trackedlink\.net/i],
        ["Bloomreach", /exponea\.com|bloomreach\.com|brsrvr\.com/i],
        ["Cordial", /cordial\.io|cordial\.com/i],
        ["Customer.io", /customer\.io/i],
        ["Listrak", /listrakbi\.com|listrak\.com/i],
        ["Sailthru", /sailthru\.com|sail-horizon/i],
        ["Blueshift", /getblueshift\.com|blueshift\.com/i],
        ["Movable Ink", /movableink\.com/i],
        ["Retention.com", /retention\.com|getemails\.com/i],
        ["Alia", /alia-app\.com|alialearn\.com|alia-prod\.com|alia app extension/i],
        ["Amped", /amped\.io/i],
        ["Recart", /recart\.com/i],
        ["BDOW (Sumo)", /sumo\.com|sumome\.com|bdow\.com/i],
        ["Popupsmart", /popupsmart\.com/i],
        ["Popconvert", /popconvert\.com/i],
        ["Wheelio", /wheelio/i],
        ["Spin-a-Sale", /spin-a-sale|spinasale/i],
        ["MailMunch", /mailmunch\.co|mailmunch\.com/i],
        ["ConvertBox", /convertbox\.com/i],
        ["Hello Bar", /hellobar\.com/i],
        ["Adoric", /adoric\.com/i],
        ["Leadpages", /leadpages\.net|leadboxes/i],
        ["Thrive Leads", /thrive-leads|tve_leads/i],
      ];
      const found: string[] = [];
      for (const [name, re] of sigs) {
        if (re.test(rawHtml)) found.push(name);
        if (found.length >= 5) break;
      }
      return found.join(", ");
    };

    const detectPlatform = (rawHtml: string): string => {
      if (!rawHtml) return "";
      const platSigs: Array<[string, RegExp]> = [
        ["Shopify", /cdn\.shopify\.com|Shopify\.theme|shopify-section|myshopify\.com|shopify-features/i],
        ["WooCommerce", /woocommerce|wc-block|wc-cart|\/wp-content\/plugins\/woocommerce/i],
        ["BigCommerce", /cdn11\.bigcommerce\.com|bigcommerce\.com\/s-/i],
        ["Magento", /Mage\.Cookies|mage\/cookies|\/static\/version\d+\/frontend/i],
        ["Squarespace", /static1\.squarespace\.com|squarespace-cdn\.com/i],
        ["Wix", /wixstatic\.com|parastorage\.com|_wix_browser_sess/i],
        ["Webflow", /website-files\.com|data-wf-site/i],
        ["Dukaan", /mydukaan\.io|dukaan\.io/i],
        ["PrestaShop", /prestashop/i],
        ["OpenCart", /catalog\/view\/theme|route=common\/home/i],
        ["Salesforce Commerce", /demandware\.store|demandware\.net/i],
        ["Framer", /framerusercontent\.com/i],
        ["WordPress", /\/wp-content\/|\/wp-includes\//i],
        ["Next.js", /\/_next\/static|__NEXT_DATA__/i],
      ];
      for (const [name, re] of platSigs) {
        if (re.test(rawHtml)) return name;
      }
      return "";
    };

    const headSlice = html.slice(0, 65536);
    const mTitle = headSlice.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = mTitle ? decodeHtml(mTitle[1]).slice(0, 300) : "";

    let description = "";
    const metaPats = [
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
    ];
    for (const pat of metaPats) {
      const m = headSlice.match(pat);
      if (m && m[1]) {
        description = decodeHtml(m[1]).slice(0, 500);
        break;
      }
    }

    let site_name = "";
    const snPats = [
      /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i,
    ];
    for (const pat of snPats) {
      const m = headSlice.match(pat);
      if (m && m[1]) {
        site_name = decodeHtml(m[1]).slice(0, 120);
        break;
      }
    }
    const extractContacts = (rawHtml: string) => {
      const phones: string[] = [];
      const seenPhoneDigits = new Set<string>();
      const addPhone = (raw: string) => {
        const cleaned = decodeHtml(raw).replace(/^tel:/i, "").split("?")[0].trim();
        const digits = cleaned.replace(/\D/g, "");
        if (digits.length < 10 || digits.length > 15) return;
        const tail = digits.slice(-10);
        if (/^(\d)\1{9}$/.test(tail) || tail === "1234567890") return;
        if (seenPhoneDigits.has(tail)) return;
        seenPhoneDigits.add(tail);
        const formatted = cleaned.replace(/[^\d+\s\-()]/g, "").trim();
        if (formatted && phones.length < 5) phones.push(formatted);
      };

      const emails: string[] = [];
      const seenEmails = new Set<string>();
      const badEmail = /(?:sentry|wixpress|example\.|shopify\.com|noreply|no-reply|\.(?:png|jpe?g|gif|svg|webp|css|js|ico)$)/i;
      const addEmail = (raw: string) => {
        const e = decodeHtml(raw).replace(/^mailto:/i, "").split("?")[0].trim().toLowerCase();
        if (!e || e.length > 80 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e) || badEmail.test(e)) return;
        if (seenEmails.has(e)) return;
        seenEmails.add(e);
        if (emails.length < 4) emails.push(e);
      };

      const socials: string[] = [];
      const seenSocials = new Set<string>();
      const badSocial = /(?:\/(?:sharer|share|intent|privacy|policy|terms|login|signup|explore|dialog|hashtag|shopify|themes|plugins|p|reel|reels|stories|tv|watch|embed)\b|sharer\.php)/i;
      const addSocial = (raw: string) => {
        let u = decodeHtml(raw).split("?")[0].split("#")[0].replace(/\/+$/, "").trim();
        if (!u) return;
        u = u.replace(/^https?:\/\/(?:www\.)?/i, "");
        if (badSocial.test("/" + u.split("/").slice(1).join("/"))) return;
        const key = u.toLowerCase();
        if (seenSocials.has(key)) return;
        seenSocials.add(key);
        if (socials.length < 6) socials.push(u);
      };

      if (rawHtml) {
        // 1) tel: links
        for (const m of rawHtml.matchAll(/href=["']tel:([^"']+)["']/gi)) addPhone(m[1]);
        // 2) wa.me / whatsapp phone links
        for (const m of rawHtml.matchAll(/(?:wa\.me\/(\d{10,15})|api\.whatsapp\.com\/send\/?\?[^"']*phone=(\d{10,15}))/gi)) {
          const d = m[1] || m[2];
          if (d) addPhone("+" + d);
        }
        // 3) Plain-text international phones (+91..., +1..., etc.) in visible text (scripts/styles/svgs stripped)
        const visibleText = rawHtml
          .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
          .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
          .replace(/<svg\b[\s\S]*?<\/svg>/gi, " ")
          .replace(/<[^>]+>/g, " ");
        for (const m of visibleText.matchAll(/\+\d{1,3}[\s\-().]*(?:\d[\s\-().]*){9,12}/g)) {
          addPhone(m[0]);
        }
        // Also catch labeled local phones (e.g., "Phone: 98765 43210" / "WhatsApp: 09876543210")
        for (const m of visibleText.matchAll(/(?:phone|call|whatsapp|contact|mobile|mob|tel)[\s:.\-|]*((?:\+?\d[\s\-().]*){10,13})/gi)) {
          if (m[1]) addPhone(m[1]);
        }
        // 4) mailto: links + plain-text emails in visible text
        for (const m of rawHtml.matchAll(/href=["']mailto:([^"']+)["']/gi)) addEmail(m[1]);
        for (const m of visibleText.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)) addEmail(m[0]);
        // 5) social links in hrefs & JSON-LD sameAs
        const socRe = /https?:\/\/(?:www\.)?(?:instagram\.com|facebook\.com|linkedin\.com|youtube\.com|x\.com|twitter\.com|wa\.me)\/[^"'\s<>\\]{2,120}/gi;
        for (const m of rawHtml.matchAll(socRe)) addSocial(m[0]);
      }
      return { phones, emails, socials };
    };

    const brand = extractBrandName(normalized, site_name, title);
    const has_footer_form = detectFooterForm(html);
    const esp = detectEsp(html);
    const platform = detectPlatform(html);
    const contacts = extractContacts(html);

    // If homepage has no phone or email, also check the Contact Us page (common on Shopify stores)
    if (contacts.phones.length === 0 || contacts.emails.length === 0) {
      const origin = parsed.origin;
      const candidateSet = new Set<string>();
      for (const m of html.matchAll(/href=["']([^"']*contact[^"']*)["']/gi)) {
        const rawHref = decodeHtml(m[1]).trim();
        if (!rawHref || /^(mailto:|tel:|javascript:|#)/i.test(rawHref)) continue;
        try {
          const resolved = new URL(rawHref, origin);
          if (resolved.hostname.replace(/^www\./i, "") === parsed.hostname.replace(/^www\./i, "")) {
            candidateSet.add(resolved.toString());
            if (candidateSet.size >= 2) break;
          }
        } catch (_e) {}
      }
      if (candidateSet.size === 0) {
        candidateSet.add(`${origin}/pages/contact`);
        candidateSet.add(`${origin}/pages/contact-us`);
        candidateSet.add(`${origin}/contact`);
      }
      const mergeContacts = (extra: { phones: string[]; emails: string[]; socials: string[] }) => {
        const seenP = new Set(contacts.phones.map((p) => p.replace(/\D/g, "").slice(-10)));
        for (const p of extra.phones) {
          const t = p.replace(/\D/g, "").slice(-10);
          if (t.length === 10 && !seenP.has(t) && contacts.phones.length < 5) {
            seenP.add(t);
            contacts.phones.push(p);
          }
        }
        const seenE = new Set(contacts.emails.map((e) => e.toLowerCase()));
        for (const e of extra.emails) {
          if (!seenE.has(e.toLowerCase()) && contacts.emails.length < 4) {
            seenE.add(e.toLowerCase());
            contacts.emails.push(e);
          }
        }
        const seenS = new Set(contacts.socials.map((s) => s.toLowerCase()));
        for (const s of extra.socials) {
          if (!seenS.has(s.toLowerCase()) && contacts.socials.length < 6) {
            seenS.add(s.toLowerCase());
            contacts.socials.push(s);
          }
        }
      };
      const fetches = [...candidateSet].slice(0, 3).map(async (cUrl) => {
        const cCtrl = new AbortController();
        const cTimer = setTimeout(() => cCtrl.abort(), 2800);
        try {
          const cr = await fetch(cUrl, {
            method: "GET",
            redirect: "follow",
            signal: cCtrl.signal,
            headers: {
              "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36",
              "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            },
          });
          if (!cr.ok) return null;
          const ct = (cr.headers.get("content-type") || "").toLowerCase();
          if (ct && !ct.includes("html") && !ct.includes("xml")) return null;
          return (await cr.text()).slice(0, 300000);
        } catch (_e) {
          return null;
        } finally {
          clearTimeout(cTimer);
        }
      });
      const pages = await Promise.all(fetches);
      for (const pHtml of pages) {
        if (pHtml) mergeContacts(extractContacts(pHtml));
      }
    }

    return new Response(JSON.stringify({ title, description, site_name, brand, has_footer_form, esp, platform, contacts }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (_err) {
    return new Response(JSON.stringify({ title: "", description: "", site_name: "", brand: "", has_footer_form: null, esp: "", platform: "", contacts: { phones: [], emails: [], socials: [] } }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
