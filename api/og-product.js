// api/og-product.js — Vercel Serverless Function v3
// يقرأ products.json من raw.githubusercontent (نفس مصدر api/share.js) — يتحدّث فور الحفظ من اللوحة

const VERCEL_URL  = 'https://technoinfodz-official.vercel.app';
const DEFAULT_IMG = `${VERCEL_URL}/assets/logo.jpg`;
const PRODUCTS_URL = 'https://raw.githubusercontent.com/samirinfodz-boop/technoinfodz-official/main/products.json';
const CRAWLER_RE  = /facebookexternalhit|Facebot|Twitterbot|LinkedInBot|WhatsApp|TelegramBot|Slackbot|Discordbot|Pinterest|SkypeUriPreview/i;

const DEFAULT_TITLE = 'TECHNO INFODZ — حلول برمجية وعتاد ذكي بالجزائر';
const DEFAULT_DESC  = 'نوفر برامج تسيير متطورة ومعدات كاشير متكاملة وأنظمة أمنية تناسب كافة الأنشطة بالجزائر';

// كاش داخل الـ instance
let cache = { at: 0, list: null };
const TTL = 5 * 60 * 1000;

async function fetchProducts() {
  if (cache.list && Date.now() - cache.at < TTL) return cache.list;
  const r = await fetch(`${PRODUCTS_URL}?v=${Date.now()}`, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`products.json: ${r.status}`);
  const data = await r.json();
  cache = { at: Date.now(), list: data.products || [] };
  return cache.list;
}

// يرجع رابط صورة مطلق (روابط raw تبقى كما هي لأنها متاحة فور الرفع، قبل اكتمال نشر Vercel)
function absImg(img) {
  if (!img || img.startsWith('data:')) return DEFAULT_IMG;
  if (img.startsWith('/')) return `${VERCEL_URL}${img}`;
  if (/^https?:\/\//.test(img)) return img;
  return `${VERCEL_URL}/${img}`;
}

const esc = s => String(s)
  .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  .replace(/</g, '&lt;').replace(/>/g, '&gt;');

// تنظيف markdown والأسطر الجديدة من الوصف
const clean = s => String(s)
  .replace(/[*_`#>]+/g, '')
  .replace(/\s+/g, ' ')
  .trim();

export default async function handler(req, res) {
  const ua        = req.headers['user-agent'] || '';
  const productId = String(req.query.id || '').replace(/[^\w-]/g, '');

  if (!productId) return res.redirect(302, `${VERCEL_URL}/product.html`);

  const pageUrl = `${VERCEL_URL}/product.html?id=${productId}`;

  // زائر عادي → الصفحة مباشرة
  if (!CRAWLER_RE.test(ua)) return res.redirect(302, pageUrl);

  let title = DEFAULT_TITLE, desc = DEFAULT_DESC, img = DEFAULT_IMG;

  try {
    const product = (await fetchProducts()).find(p => String(p.id) === productId);
    if (product) {
      title = `${product.name} — TECHNO INFODZ`;
      desc  = product.desc
        ? clean(product.desc).slice(0, 200)
        : `${product.cat || ''} | ${product.price || 'تواصل معنا'}`;
      img   = absImg(product.img);
    }
  } catch (e) {
    console.error('fetchProducts error:', e.message);
  }

  const [t, d, i, u] = [esc(title), esc(desc), esc(img), esc(pageUrl)];

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8"/>
  <title>${t}</title>
  <meta name="description"         content="${d}"/>
  <meta property="og:title"        content="${t}"/>
  <meta property="og:description"  content="${d}"/>
  <meta property="og:image"        content="${i}"/>
  <meta property="og:url"          content="${u}"/>
  <meta property="og:type"         content="product"/>
  <meta property="og:site_name"    content="TECHNO INFODZ"/>
  <meta property="og:locale"       content="ar_DZ"/>
  <meta name="twitter:card"        content="summary_large_image"/>
  <meta name="twitter:title"       content="${t}"/>
  <meta name="twitter:description" content="${d}"/>
  <meta name="twitter:image"       content="${i}"/>
  <link rel="canonical"            href="${u}"/>
  <meta http-equiv="refresh"       content="0;url=${u}"/>
</head>
<body><p>جاري التوجيه... <a href="${u}">اضغط هنا</a></p></body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=UTF-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  return res.status(200).send(html);
}
