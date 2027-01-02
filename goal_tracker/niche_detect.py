"""Tier 2 automatic niche detection using URL keywords, self-learned history, and HTML metadata."""

from __future__ import annotations

import html
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Iterable, Optional

_DETECT_EDGE_URL = "https://avyvdcggmhumnxxkhlla.supabase.co/functions/v1/detect-niche"

NICHE_KEYWORDS: dict[str, tuple[str, ...]] = {
    "Skincare": (
        "skincare", "skin care", "serum", "moisturizer", "moisturiser", "cleanser",
        "sunscreen", "retinol", "niacinamide", "acne", "spf", "toner", "derma",
        "glow", "face wash", "sheet mask", "anti-aging", "hyaluronic", "exfoliant",
    ),
    "Face & Body Care": (
        "body care", "bodycare", "body wash", "body lotion", "body butter",
        "body cream", "body oil", "body mist", "body loving", "bodyloving",
        "body love", "shower gel", "body scrub", "hand cream", "deodorant",
        "bath & body", "bath and body", "personal care", "grooming",
        "face & body", "face and body", "hair care", "haircare", "shampoo",
        "conditioner", "hair oil", "soap", "hygiene",
    ),
    "Beauty": (
        "beauty", "makeup", "cosmetics", "lipstick", "foundation", "mascara",
        "concealer", "blush", "eyeshadow", "nail polish", "lip gloss", "lash",
        "brow", "glam", "skin tint",
    ),
    "Apparel": (
        "apparel", "clothing", "fashion", "streetwear", "menswear", "womenswear",
        "t-shirt", "tshirt", "hoodie", "jacket", "denim", "jeans", "dress",
        "kurta", "saree", "ethnic", "activewear", "athleisure", "sportswear",
        "outerwear", "knitwear", "linen", "wardrobe", "garment", "jogger",
        "trouser", "legging", "footwear", "sneaker", "shoes", "shirt", "wear",
    ),
    "Clothing Accessories": (
        "accessories", "jewellery", "jewelry", "watches", "belt", "wallet",
        "sunglass", "eyewear", "handbag", "tote", "backpack", "bracelet",
        "necklace", "earring", "socks", "scarf",
    ),
    "Supplements": (
        "supplement", "protein", "whey", "creatine", "vitamin", "multivitamin",
        "nutra", "nutraceutical", "wellness", "collagen", "probiotic", "electrolyte",
        "ashwagandha", "biotin", "omega", "pre-workout", "capsule", "ayurved",
        "immunity", "nutrition", "herbal",
    ),
    "Beverages": (
        "beverage", "coffee", "tea", "matcha", "chai", "brew", "roaster",
        "espresso", "soda", "juice", "kombucha", "hydration", "sparkling",
        "energy drink", "drink", "cold brew", "cocoa",
    ),
    "Candy & Sweets": (
        "candy", "sweets", "chocolate", "confection", "mithai", "gummy",
        "gummies", "toffee", "caramel", "fudge", "dessert", "cookie",
        "brownie", "truffle", "cacao",
    ),
    "Food": (
        "food", "snack", "granola", "oats", "cereal", "spice", "sauce",
        "pickle", "honey", "peanut butter", "nut butter", "pasta", "noodle",
        "chips", "makhana", "cracker", "bakery", "pantry", "dry fruit",
        "ghee", "condiment", "organic food",
    ),
    "Perfumes & Fragrances": (
        "perfume", "fragrance", "scent", "cologne", "eau de parfum", "edp",
        "attar", "oud", "body mist", "diffuser", "aroma", "parfum",
    ),
}

_STOP_WORDS = {
    "www", "com", "in", "co", "io", "ai", "life", "shop", "store", "online",
    "official", "india", "the", "and", "for", "with", "from", "your", "our",
    "get", "try", "my", "by", "club", "house", "brand", "labs", "lab", "co",
    "net", "org", "xyz", "me", "us", "uk", "global", "direct", "home", "page",
}

_META_CACHE: dict[str, tuple[str, str, str]] = {}
_AUDIT_CACHE: dict[str, tuple[Optional[bool], str, str]] = {}


def normalize_url(raw_url: str) -> str:
    s = (raw_url or "").strip()
    if not s:
        return ""
    if not re.match(r"^https?://", s, re.IGNORECASE):
        s = "https://" + s
    return s


def extract_domain_text(raw_url: str) -> str:
    url = normalize_url(raw_url)
    if not url:
        return ""
    try:
        host = (urllib.parse.urlparse(url).hostname or "").lower()
    except Exception:
        return ""
    host = re.sub(r"^www\.", "", host)
    return re.sub(r"[^a-z0-9]+", " ", host).strip()


def extract_brand_name(raw_url: str, site_name: str, title: str) -> str:
    """Extract properly spaced brand name from og:site_name or <title>, sanity-checked against domain."""
    url = normalize_url(raw_url)
    host_slug = ""
    if url:
        try:
            host = (urllib.parse.urlparse(url).hostname or "").lower()
            host = re.sub(r"^www\.", "", host)
            host_slug = re.sub(r"[^a-z0-9]", "", host.split(".")[0])
        except Exception:
            host_slug = ""

    bad_names = {
        "home", "homepage", "home page", "welcome", "index", "store", "shop",
        "online store", "just a moment", "attention required", "access denied",
        "403 forbidden", "404 not found", "loading", "coming soon",
    }

    def _clean(raw: str) -> str:
        s = (raw or "").strip()
        if not s:
            return ""
        s = re.sub(r"^(welcome to|official site of|official store of|official website of)\s+", "", s, flags=re.IGNORECASE).strip()
        s = re.split(r"\s*(?:\||–|—|·|•|::|\s+-\s+|\s*:\s+)", s)[0].strip()
        s = s.strip("\"'“”‘’").strip()
        if not s or len(s) < 2 or len(s) > 48 or s.lower() in bad_names:
            return ""
        bare = re.sub(r"^https?://", "", s, flags=re.IGNORECASE).split("/")[0].strip()
        if re.match(r"^([a-z0-9-]+\.)+[a-z]{2,}$", bare, flags=re.IGNORECASE):
            return ""
        if s == s.lower() and re.search(r"[a-z]", s):
            s = re.sub(r"\b[a-z]", lambda m: m.group(0).upper(), s)
        return s

    def _matches_domain(cand: str) -> bool:
        if not host_slug:
            return True
        c_slug = re.sub(r"[^a-z0-9]", "", cand.lower())
        if not c_slug:
            return False
        if c_slug == host_slug or c_slug in host_slug or host_slug in c_slug:
            return True
        first_word = re.sub(r"[^a-z0-9]", "", cand.lower().split()[0])
        return len(first_word) >= 3 and first_word in host_slug

    sn = _clean(site_name)
    if sn and _matches_domain(sn):
        return sn
    ti = _clean(title)
    if ti and _matches_domain(ti):
        return ti
    return ""


def _fetch_via_edge_function(url: str, timeout: float = 5.0) -> tuple[str, str, str, Optional[bool], str, str]:
    """Fallback to Supabase detect-niche edge function (Deno fetch) when urllib is blocked."""
    try:
        payload = json.dumps({"url": url}).encode("utf-8")
        req = urllib.request.Request(
            _DETECT_EDGE_URL,
            data=payload,
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if getattr(resp, "status", 200) >= 400:
                return ("", "", "", None, "", "")
            data = json.loads(resp.read(131072).decode("utf-8", errors="ignore") or "{}")
            has_ff = data.get("has_footer_form")
            if has_ff not in (True, False):
                has_ff = None
            return (
                str(data.get("title") or "").strip(),
                str(data.get("description") or "").strip(),
                str(data.get("site_name") or "").strip(),
                has_ff,
                str(data.get("esp") or "").strip(),
                str(data.get("platform") or "").strip(),
            )
    except Exception:
        return ("", "", "", None, "", "")


def fetch_site_metadata(raw_url: str, timeout: float = 4.5) -> tuple[str, str, str]:
    """Fetch (title, description, site_name) from the first 64KB of a website's HTML."""
    url = normalize_url(raw_url)
    if not url:
        return ("", "", "")
    parsed = urllib.parse.urlparse(url)
    host = (parsed.hostname or "").lower()
    if not host or "." not in host:
        return ("", "", "")
    if host in _META_CACHE:
        return _META_CACHE[host]
    title = ""
    desc = ""
    site_name = ""
    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
                ),
                "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            },
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            ctype = str(resp.headers.get("Content-Type") or "").lower()
            if ctype and "html" not in ctype and "xml" not in ctype:
                _META_CACHE[host] = ("", "", "")
                return ("", "", "")
            raw = resp.read(2621440).decode("utf-8", errors="ignore")
        head_raw = raw[:65536]
        m_title = re.search(r"<title[^>]*>(.*?)</title>", head_raw, re.IGNORECASE | re.DOTALL)
        if m_title:
            title = html.unescape(re.sub(r"\s+", " ", m_title.group(1))).strip()
        for pat in (
            r'<meta[^>]+property=["\']og:site_name["\'][^>]+content=["\']([^"\']+)["\']',
            r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:site_name["\']',
        ):
            m_sn = re.search(pat, head_raw, re.IGNORECASE | re.DOTALL)
            if m_sn:
                site_name = html.unescape(re.sub(r"\s+", " ", m_sn.group(1))).strip()
                break
        for pat in (
            r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']',
            r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+name=["\']description["\']',
            r'<meta[^>]+property=["\']og:description["\'][^>]+content=["\']([^"\']+)["\']',
            r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:description["\']',
        ):
            m_desc = re.search(pat, head_raw, re.IGNORECASE | re.DOTALL)
            if m_desc:
                desc = html.unescape(re.sub(r"\s+", " ", m_desc.group(1))).strip()
                break
        # Check footer + pre-footer newsletter band + informational ESP (never assumes popup presence)
        def _has_email_signup(snippet: str) -> bool:
            if not snippet:
                return False
            if re.search(r'<input[^>]+type=["\']email["\']', snippet, re.IGNORECASE):
                return True
            if re.search(r'<input[^>]+(?:name|id|placeholder|aria-label)=["\'][^"\']*(?:email|e-mail|newsletter|subscribe)[^"\']*["\']', snippet, re.IGNORECASE):
                return True
            if re.search(r"(?:klaviyo-form-|omnisend-embedded|mc_embed_signup|shopify-forms|data-testid=[\"'][^\"']*newsletter)", snippet, re.IGNORECASE):
                return True
            for form_html in re.findall(r"<form\b.*?</form>", snippet, re.IGNORECASE | re.DOTALL):
                if re.search(r'action=["\'][^"\']*\/(?:search|login|account|cart|checkout)', form_html, re.IGNORECASE):
                    continue
                if re.search(r"(?:newsletter|subscribe|customer_posted|klaviyo|omnisend|mailchimp|signup|sign-up|contact\[email\]|contact_email)", form_html, re.IGNORECASE):
                    return True
            return False

        has_footer_form: Optional[bool] = None
        footers = re.findall(r"<footer\b[^>]*>.*?</footer>", raw, re.IGNORECASE | re.DOTALL)
        if footers:
            if _has_email_signup("\n".join(footers)):
                has_footer_form = True
            else:
                m_foot = re.search(r"<footer\b", raw, re.IGNORECASE)
                pre_footer = raw[max(0, m_foot.start() - 35000):m_foot.start()] if m_foot and m_foot.start() > 0 else ""
                has_footer_form = True if _has_email_signup(pre_footer) else False
        else:
            tail = raw[max(0, len(raw) - 50000):]
            if _has_email_signup(tail):
                has_footer_form = True
        esp_sigs = [
            ("Klaviyo", r"klaviyo\.com|static\.klaviyo|_learnq"),
            ("Omnisend", r"omnisend\.com|omnisnippet"),
            ("Mailchimp", r"chimpstatic\.com|list-manage\.com|mailchimp\.com"),
            ("GoSquared", r"gosquared\.com|d1l6p2sc9645hc\.cloudfront\.net"),
            ("Brevo", r"brevo\.com|sibautomation\.com|sendinblue\.com"),
            ("Privy", r"privy\.com|widget\.privy"),
            ("Attentive", r"attn\.tv|attentivemobile\.com"),
            ("Postscript", r"postscript\.io|sdk\.postscript"),
            ("Yotpo", r"smsbump|yotpo\.com/email"),
            ("HubSpot", r"hs-scripts\.com|hsforms\.net|hbspt\.forms"),
            ("ActiveCampaign", r"trackcmp\.net|activehosted\.com|activecampaign\.com"),
            ("MailerLite", r"mailerlite\.com|assets\.mlcdn\.com"),
            ("Kit", r"convertkit\.com|ck\.page"),
            ("Drip", r"getdrip\.com|_dcq"),
            ("Flodesk", r"flodesk\.com"),
            ("Sender", r"cdn\.sender\.net"),
            ("Campaign Monitor", r"createsend\.com|campaignmonitor\.com"),
            ("Constant Contact", r"constantcontact\.com|ctctcdn\.com"),
            ("Justuno", r"justuno\.com"),
            ("Wisepops", r"wisepops\.net|wisepops\.com"),
            ("OptiMonk", r"optimonk\.com"),
            ("Sleeknote", r"sleeknote\.com"),
            ("OptinMonster", r"optinmonster\.com|omappapi\.com"),
            ("Poptin", r"poptin\.com"),
            ("MoEngage", r"moengage\.com"),
            ("WebEngage", r"webengage\.com"),
            ("CleverTap", r"clevertap\.com|wzrkt\.com"),
            ("Wigzo", r"wigzo\.com|wigzopush"),
            ("PushOwl", r"pushowl\.com"),
            ("Shopify Forms", r"forms\.shopifycdn\.com|shopify-forms"),
            ("GoKwik", r"gokwik\.co|kwikengage|kwikpass"),
            ("BiteSpeed", r"bitespeed\.co"),
            ("LimeChat", r"limechat\.ai"),
            ("Interakt", r"interakt\.shop|interakt\.ai"),
            ("Wati", r"wati\.io|clare\.ai"),
            ("Bik", r"bik\.ai|bikayi\.com"),
            ("QuickReply", r"quickreply\.ai"),
            ("AiSensy", r"aisensy\.com"),
            ("Spur", r"spurnow\.com|spur-app"),
            ("Zoko", r"zoko\.io"),
            ("DelightChat", r"delightchat\.io"),
            ("DoubleTick", r"doubletick\.io"),
            ("Contlo", r"contlo\.com"),
            ("Gupshup", r"gupshup\.io"),
            ("Shiprocket Engage", r"shiprocket\.co/engage|engage\.shiprocket"),
            ("Emarsys", r"emarsys\.net|emarsys\.com|scarabresearch\.com"),
            ("Braze", r"braze\.com|appboycdn\.com"),
            ("Iterable", r"iterable\.com"),
            ("Dotdigital", r"dotdigital\.com|dotmailer\.com|trackedlink\.net"),
            ("Bloomreach", r"exponea\.com|bloomreach\.com|brsrvr\.com"),
            ("Cordial", r"cordial\.io|cordial\.com"),
            ("Customer.io", r"customer\.io"),
            ("Listrak", r"listrakbi\.com|listrak\.com"),
            ("Sailthru", r"sailthru\.com|sail-horizon"),
            ("Blueshift", r"getblueshift\.com|blueshift\.com"),
            ("Movable Ink", r"movableink\.com"),
            ("Retention.com", r"retention\.com|getemails\.com"),
            ("Alia", r"alia-app\.com|alialearn\.com|alia-prod\.com|alia app extension"),
            ("Amped", r"amped\.io"),
            ("Recart", r"recart\.com"),
            ("BDOW (Sumo)", r"sumo\.com|sumome\.com|bdow\.com"),
            ("Popupsmart", r"popupsmart\.com"),
            ("Popconvert", r"popconvert\.com"),
            ("Wheelio", r"wheelio"),
            ("Spin-a-Sale", r"spin-a-sale|spinasale"),
            ("MailMunch", r"mailmunch\.co|mailmunch\.com"),
            ("ConvertBox", r"convertbox\.com"),
            ("Hello Bar", r"hellobar\.com"),
            ("Adoric", r"adoric\.com"),
            ("Leadpages", r"leadpages\.net|leadboxes"),
            ("Thrive Leads", r"thrive-leads|tve_leads"),
        ]
        found_esps = []
        for esp_name, esp_pat in esp_sigs:
            if re.search(esp_pat, raw, re.IGNORECASE):
                found_esps.append(esp_name)
                if len(found_esps) >= 5:
                    break
        esp = ", ".join(found_esps)
        plat_sigs = [
            ("Shopify", r"cdn\.shopify\.com|Shopify\.theme|shopify-section|myshopify\.com|shopify-features"),
            ("WooCommerce", r"woocommerce|wc-block|wc-cart|/wp-content/plugins/woocommerce"),
            ("BigCommerce", r"cdn11\.bigcommerce\.com|bigcommerce\.com/s-"),
            ("Magento", r"Mage\.Cookies|mage/cookies|/static/version\d+/frontend"),
            ("Squarespace", r"static1\.squarespace\.com|squarespace-cdn\.com"),
            ("Wix", r"wixstatic\.com|parastorage\.com|_wix_browser_sess"),
            ("Webflow", r"website-files\.com|data-wf-site"),
            ("Dukaan", r"mydukaan\.io|dukaan\.io"),
            ("PrestaShop", r"prestashop"),
            ("OpenCart", r"catalog/view/theme|route=common/home"),
            ("Salesforce Commerce", r"demandware\.store|demandware\.net"),
            ("Framer", r"framerusercontent\.com"),
            ("WordPress", r"/wp-content/|/wp-includes/"),
            ("Next.js", r"/_next/static|__NEXT_DATA__"),
        ]
        platform = ""
        for plat_name, plat_pat in plat_sigs:
            if re.search(plat_pat, raw, re.IGNORECASE):
                platform = plat_name
                break
        _AUDIT_CACHE[host] = (has_footer_form, esp, platform)
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        pass
    if not (title or desc or site_name):
        et, ed, es, eff, eesp, eplat = _fetch_via_edge_function(url, timeout=5.0)
        if et or ed or es or eff is not None or eesp or eplat:
            title = et or title
            desc = ed or desc
            site_name = es or site_name
            if host not in _AUDIT_CACHE or _AUDIT_CACHE[host] == (None, "", ""):
                _AUDIT_CACHE[host] = (eff, eesp, eplat)
    result = (title[:300], desc[:500], site_name[:120])
    if title or desc or site_name:
        _META_CACHE[host] = result
    return result


def match_niche_from_text(
    raw_url: str,
    title: str,
    description: str,
    allowed_niches: Iterable[str],
    leads: Optional[Iterable[dict[str, Any]]] = None,
) -> str:
    """Return a single niche strictly from allowed_niches, or '' if no confident match."""
    canonical: dict[str, str] = {}
    for n in allowed_niches:
        s = str(n or "").strip()
        if s:
            canonical.setdefault(s.lower(), s)
    if not canonical:
        return ""

    domain_txt = extract_domain_text(raw_url)
    title_txt = (title or "").lower()
    desc_txt = (description or "").lower()
    scores: dict[str, int] = {}

    def add_score(niche_key: str, pts: int) -> None:
        if niche_key in canonical:
            scores[niche_key] = scores.get(niche_key, 0) + pts

    # 1. Keyword matching against allowed niches
    for preset_name, kws in NICHE_KEYWORDS.items():
        nk = preset_name.lower()
        if nk not in canonical:
            continue
        for kw in kws:
            pat = r"\b" + re.escape(kw) + r"\b" if " " in kw or len(kw) <= 3 else re.escape(kw)
            if domain_txt and re.search(pat, domain_txt):
                add_score(nk, 3)
            if title_txt and re.search(pat, title_txt):
                add_score(nk, 3)
            if desc_txt and re.search(pat, desc_txt):
                add_score(nk, 2)

    # 2. Direct name match for custom user-added niches inside allowed_niches
    for nk, label in canonical.items():
        if nk in {k.lower() for k in NICHE_KEYWORDS}:
            continue
        if len(nk) >= 4:
            if domain_txt and nk in domain_txt:
                add_score(nk, 3)
            if title_txt and nk in title_txt:
                add_score(nk, 3)
            if desc_txt and nk in desc_txt:
                add_score(nk, 2)

    # 3. Self-learned domain token -> niche associations from existing leads
    if leads and domain_txt:
        tokens = {t for t in domain_txt.split() if len(t) >= 4 and t not in _STOP_WORDS}
        if tokens:
            for lead in leads:
                ln = str((lead or {}).get("niche") or "").strip().lower()
                if ln not in canonical:
                    continue
                ld = extract_domain_text(str((lead or {}).get("website_url") or ""))
                if not ld:
                    continue
                ltoks = {t for t in ld.split() if len(t) >= 4 and t not in _STOP_WORDS}
                if tokens & ltoks:
                    add_score(ln, 2)

    if not scores:
        return ""
    best_key, best_score = max(scores.items(), key=lambda kv: kv[1])
    if best_score < 2:
        return ""
    return canonical[best_key]


def detect_site_info(
    raw_url: str,
    allowed_niches: Iterable[str],
    leads: Optional[Iterable[dict[str, Any]]] = None,
    fetch_metadata: bool = True,
) -> dict[str, str]:
    """Detect {'niche', 'brand'} from URL + HTML metadata."""
    if not (raw_url or "").strip():
        return {"niche": "", "brand": ""}
    if not fetch_metadata:
        return {
            "niche": match_niche_from_text(raw_url, "", "", allowed_niches, leads=leads),
            "brand": "",
        }
    title, desc, site_name = fetch_site_metadata(raw_url)
    host = ""
    try:
        norm = raw_url.strip() if re.match(r"^https?://", raw_url.strip(), re.I) else f"https://{raw_url.strip()}"
        host = (urllib.parse.urlparse(norm).hostname or "").lower().removeprefix("www.")
    except Exception:
        host = ""
    has_footer_form, esp, platform = _AUDIT_CACHE.get(host, (None, "", ""))
    return {
        "niche": match_niche_from_text(raw_url, title, desc, allowed_niches, leads=leads),
        "brand": extract_brand_name(raw_url, site_name, title),
        "has_footer_form": has_footer_form,
        "esp": esp,
        "platform": platform,
    }


def detect_niche_for_url(
    raw_url: str,
    allowed_niches: Iterable[str],
    leads: Optional[Iterable[dict[str, Any]]] = None,
    fetch_metadata: bool = True,
) -> str:
    """Detect a niche strictly from allowed_niches using URL + optional HTML metadata."""
    return detect_site_info(raw_url, allowed_niches, leads=leads, fetch_metadata=fetch_metadata)["niche"]
