"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

// Load optional .env without extra dependencies
const envFile = path.join(ROOT_DIR, ".env");
if (fs.existsSync(envFile)) {
  for (const rawLine of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq > 0) {
      const k = line.slice(0, eq).trim();
      const v = line.slice(eq + 1).trim();
      if (!(k in process.env)) process.env[k] = v;
    }
  }
}

const PORT = Number(process.env.PORT || 4192);
const ADMIN_KEY = process.env.BLC_ADMIN_KEY || "blc-dhanbad-1970";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";
const DB_PATH = path.join(DATA_DIR, "blc.sqlite");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

// Public static files allowlisted cleanly; backend code and database stay blocked
const BLOCKED_PREFIXES = ["/.git", "/data", "/server.js", "/package.json", "/package-lock.json", "/.env", "/render.yaml", "/.github"];

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec(`
  CREATE TABLE IF NOT EXISTS outlets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    area TEXT NOT NULL,
    tag TEXT NOT NULL,
    phone TEXT NOT NULL,
    hours TEXT NOT NULL,
    query TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Open'
  );

  CREATE TABLE IF NOT EXISTS products (
    variant_id INTEGER PRIMARY KEY,
    product_id TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    source_section TEXT NOT NULL,
    price_inr INTEGER NOT NULL,
    size_label TEXT NOT NULL,
    image_path TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    outlet TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shortlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    share_code TEXT UNIQUE NOT NULL,
    customer_name TEXT,
    customer_phone TEXT,
    preferred_outlet TEXT,
    items_json TEXT NOT NULL,
    subtotal_inr INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function seedDatabase() {
  const outletCount = db.prepare("SELECT COUNT(*) AS cnt FROM outlets").get().cnt;
  if (outletCount === 0) {
    const seedOutlets = [
      ["01", "Shree Choudhary Emporium", "Dhanbad", "Howrah Motor, Bank More, Dhanbad, Jharkhand", "Flagship", "+91 92341 98902", "10:00 AM - 9:00 PM", "Shree Choudhary Emporium Howrah Motor Bank More Dhanbad"],
      ["02", "The Family Shop", "Dhanbad", "Krishna Plaza, Bank More, Dhanbad, Jharkhand", "Family Store", "+91 92341 98902", "10:00 AM - 9:00 PM", "The Family Shop Krishna Plaza Bank More Dhanbad"],
      ["03", "BLC Associates", "Dhanbad", "Hirapur, Dhanbad, Jharkhand", "City Store", "+91 92341 98902", "10:00 AM - 9:00 PM", "Bihari Lal Choudhary Hirapur Dhanbad"],
      ["04", "Choudhary Bazar", "Dhanbad", "Bartand, Dhanbad, Jharkhand", "Departmental", "+91 92341 98902", "10:00 AM - 9:00 PM", "Choudhary Bazar Bartand Dhanbad"],
      ["05", "Agarwal Associates", "Dhanbad", "Kendua, Dhanbad, Jharkhand (1970 Origin)", "Heritage 1970", "+91 92341 98902", "10:00 AM - 9:00 PM", "Bihari Lal Choudhary Kendua Dhanbad"],
      ["06", "Choudhary Associates", "Dhanbad", "Govindpur, Dhanbad, Jharkhand", "Regional Hub", "+91 92341 98902", "10:00 AM - 9:00 PM", "Choudhary Associates Govindpur Dhanbad"],
      ["07", "Impex Jharia", "Jharia", "Bata More, Jharia, Dhanbad, Jharkhand", "Jharia", "+91 92341 98902", "10:00 AM - 9:00 PM", "Bihari Lal Choudhary Bata More Jharia Dhanbad"],
      ["08", "Impex Katras", "Katras", "Pachgarhi Bazar, Katras, Dhanbad, Jharkhand", "Katras", "+91 92341 98902", "10:00 AM - 9:00 PM", "Bihari Lal Choudhary Pachgarhi Bazar Katras Dhanbad"],
      ["09", "Impex Baliapur", "Dhanbad", "Near Baliapur Thana, Dhanbad, Jharkhand", "Baliapur", "+91 92341 98902", "10:00 AM - 9:00 PM", "Impex Baliapur Near Baliapur Thana Dhanbad"],
      ["10", "BLC Fashion World", "Bokaro", "Near Chandra Talkies, Chas, Bokaro, Jharkhand", "Chas Bokaro", "+91 92341 98902", "10:00 AM - 9:00 PM", "BLC Fashion World Chandra Talkies Chas Bokaro"],
      ["11", "Impex Jamtara", "Jamtara", "Subhash Chowk, Sarkheldih Road, Jamtara, Jharkhand", "Jamtara", "+91 92341 98902", "10:00 AM - 9:00 PM", "Impex Jamtara Subhash Chowk Jamtara"],
      ["12", "Impex Ranchi", "Ranchi", "Ratu Road, Ranchi, Jharkhand", "Capital Store", "+91 92341 98902", "10:00 AM - 9:00 PM", "Bihari Lal Choudhary Ratu Road Ranchi"]
    ];
    const stmt = db.prepare("INSERT INTO outlets (id, name, city, area, tag, phone, hours, query) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    for (const row of seedOutlets) stmt.run(...row);
  }

  const productCount = db.prepare("SELECT COUNT(*) AS cnt FROM products").get().cnt;
  if (productCount === 0) {
    const runwaySeeds = [
      { pid: "blc-sherwani-ivory", name: "Ivory Raw-Silk Wedding Sherwani", cat: "Men's Wedding Ethnic", price: 14999, img: "./assets/look1_top.webp", base: 610100, sizes: ["38", "40", "42", "44"] },
      { pid: "blc-velvet-stole", name: "Maroon Velvet Zari Wedding Stole", cat: "Bridal & Groom Accessories", price: 2999, img: "./assets/look1_mid.webp", base: 610200, sizes: ["Standard (2.2m)"] },
      { pid: "blc-mojari-tan", name: "Handcrafted Embroidered Mojari Jutti", cat: "Ethnic Footwear", price: 2499, img: "./assets/look1_low.webp", base: 610300, sizes: ["7", "8", "9", "10", "11"] },
      { pid: "blc-saree-crimson", name: "Crimson Banarasi Zari Silk Saree", cat: "Women's Heritage Silk", price: 6499, img: "./assets/look2_mid.webp", base: 620100, sizes: ["5.5m + 0.8m Blouse"] },
      { pid: "blc-blouse-zari", name: "Antique Zari Brocade Blouse", cat: "Custom Tailoring Studio", price: 2199, img: "./assets/look2_top.webp", base: 620200, sizes: ["34", "36", "38", "40"] },
      { pid: "blc-heel-gold", name: "Antique Gold Festive Block Heel", cat: "Women's Ethnic Footwear", price: 1899, img: "./assets/look2_low.webp", base: 620300, sizes: ["5", "6", "7", "8", "9"] },
      { pid: "blc-suit-charcoal", name: "Charcoal Bespoke Two-Piece Suit", cat: "Men's Classic Formal", price: 8999, img: "./assets/look3_top.webp", base: 630100, sizes: ["38", "40", "42", "44"] },
      { pid: "blc-shirt-tie", name: "Egyptian Cotton Shirt & Silk Tie", cat: "Men's Formal Essentials", price: 2499, img: "./assets/look3_mid.webp", base: 630200, sizes: ["39", "40", "42", "44"] },
      { pid: "blc-oxford-tan", name: "Burnished Tan Leather Oxfords", cat: "Formal Footwear", price: 3499, img: "./assets/look3_low.webp", base: 630300, sizes: ["7", "8", "9", "10", "11"] },
      { pid: "blc-lehenga-choli", name: "Emerald Zardozi Velvet Choli", cat: "Bridal Atelier", price: 4499, img: "./assets/look4_top.webp", base: 640100, sizes: ["34", "36", "38", "40"] },
      { pid: "blc-lehenga-skirt", name: "Emerald & Antique Gold Bridal Lehenga", cat: "Women's Wedding Wear", price: 18999, img: "./assets/look4_mid.webp", base: 640200, sizes: ["S", "M", "L", "Custom Fit"] },
      { pid: "blc-sandal-emerald", name: "Gold Embroidered Bridal Heel", cat: "Festive Footwear", price: 2299, img: "./assets/look4_low.webp", base: 640300, sizes: ["5", "6", "7", "8"] },
      { pid: "blc-kurti-teal", name: "Peacock-Teal Chikankari Kurti", cat: "Women's Contemporary Daily", price: 1899, img: "./assets/look5_top.webp", base: 650100, sizes: ["S", "M", "L", "XL", "XXL"] },
      { pid: "blc-palazzo-ivory", name: "Ivory Wide-Leg Cotton Palazzo", cat: "Women's Bottoms", price: 1199, img: "./assets/look5_mid.webp", base: 650200, sizes: ["S", "M", "L", "XL"] },
      { pid: "blc-kohlapuri-flat", name: "Handcrafted Leather Kohlapuri", cat: "Everyday Footwear", price: 999, img: "./assets/look5_low.webp", base: 650300, sizes: ["5", "6", "7", "8", "9"] },
      { pid: "blc-linen-olive", name: "Olive Linen Textured Overshirt", cat: "Men's Urban Casual", price: 2199, img: "./assets/look6_top.webp", base: 660100, sizes: ["S", "M", "L", "XL"] },
      { pid: "blc-denim-dark", name: "Tailored Indigo Selvedge Denim", cat: "Men's Casualwear", price: 2499, img: "./assets/look6_mid.webp", base: 660200, sizes: ["30", "32", "34", "36"] },
      { pid: "blc-sneaker-tan", name: "Classic Tan Court Sneakers", cat: "Urban Footwear", price: 2799, img: "./assets/look6_low.webp", base: 660300, sizes: ["7", "8", "9", "10", "11"] }
    ];
    const railSeeds = [
      { pid: "rail-0", name: "Ivory Raw-Silk Sherwani", cat: "Men's Wedding Ethnic", price: 14999, img: "./assets/rail0.webp", vid: 99000001 },
      { pid: "rail-1", name: "Maroon Silk Brocade Bandhgala", cat: "Festive Nehru Jacket", price: 4499, img: "./assets/rail1.webp", vid: 99000002 },
      { pid: "rail-2", name: "Charcoal Bespoke Formal Suit", cat: "Men's Classic Formal", price: 8999, img: "./assets/rail2.webp", vid: 99000003 },
      { pid: "rail-3", name: "Crimson Banarasi Silk Saree", cat: "Women's Heritage Silk", price: 6499, img: "./assets/rail3.webp", vid: 99000004 },
      { pid: "rail-4", name: "Emerald Zardozi Bridal Lehenga", cat: "Women's Wedding Bridal", price: 18999, img: "./assets/rail4.webp", vid: 99000005 },
      { pid: "rail-5", name: "Peacock-Teal Brocade Bandhgala", cat: "Contemporary Festive", price: 4299, img: "./assets/rail5.webp", vid: 99000006 },
      { pid: "rail-6", name: "Midnight Navy Formal Suit", cat: "Tailored Executive", price: 9499, img: "./assets/rail6.webp", vid: 99000007 },
      { pid: "rail-7", name: "Wine-Plum Zari Silk Saree", cat: "Bridal Silk Weave", price: 7299, img: "./assets/rail7.webp", vid: 99000008 }
    ];
    const stmt = db.prepare("INSERT INTO products (variant_id, product_id, name, category, source_section, price_inr, size_label, image_path) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    for (const p of runwaySeeds) {
      p.sizes.forEach((sz, idx) => stmt.run(p.base + idx + 1, p.pid, p.name, p.cat, "runway", p.price, sz, p.img));
    }
    for (const r of railSeeds) {
      stmt.run(r.vid, r.pid, r.name, r.cat, "3d-rail", r.price, "Standard Fit", r.img);
    }
  }
}

seedDatabase();

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", CORS_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Admin-Key");
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, limitBytes = 65536) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function isAuthorizedAdmin(req) {
  const headerKey = req.headers["x-admin-key"] || "";
  const authHeader = req.headers["authorization"] || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const supplied = String(headerKey || bearer);
  if (!supplied) return false;
  const a = Buffer.from(supplied);
  const b = Buffer.from(ADMIN_KEY);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sanitizeText(val, maxLen = 240) {
  return String(val || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, maxLen);
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (req.method === "OPTIONS") {
    setCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  // API Routing
  if (pathname.startsWith("/api/")) {
    try {
      if (pathname === "/api/health" && req.method === "GET") {
        const stats = {
          outlets: db.prepare("SELECT COUNT(*) AS cnt FROM outlets").get().cnt,
          variants: db.prepare("SELECT COUNT(*) AS cnt FROM products").get().cnt,
          enquiries: db.prepare("SELECT COUNT(*) AS cnt FROM enquiries").get().cnt,
          shortlists: db.prepare("SELECT COUNT(*) AS cnt FROM shortlists").get().cnt
        };
        return sendJson(res, 200, { ok: true, service: "BLC Impex API", est: 1970, stats, timestamp: new Date().toISOString() });
      }

      if (pathname === "/api/outlets" && req.method === "GET") {
        const city = sanitizeText(reqUrl.searchParams.get("city"), 40);
        const q = sanitizeText(reqUrl.searchParams.get("q"), 80).toLowerCase();
        let rows = db.prepare("SELECT * FROM outlets ORDER BY id ASC").all();
        if (city && city !== "All") rows = rows.filter((o) => o.city.toLowerCase() === city.toLowerCase());
        if (q) rows = rows.filter((o) => `${o.name} ${o.area} ${o.city} ${o.tag}`.toLowerCase().includes(q));
        return sendJson(res, 200, { count: rows.length, outlets: rows });
      }

      if (pathname === "/api/catalog" && req.method === "GET") {
        const source = sanitizeText(reqUrl.searchParams.get("source"), 24);
        let rows = db.prepare("SELECT * FROM products ORDER BY variant_id ASC").all();
        if (source) rows = rows.filter((p) => p.source_section === source);
        return sendJson(res, 200, { count: rows.length, variants: rows });
      }

      if (pathname === "/api/enquiries" && req.method === "POST") {
        const body = await readJsonBody(req);
        const name = sanitizeText(body.name, 80);
        const phone = sanitizeText(body.phone, 24);
        const email = sanitizeText(body.email, 100);
        const outlet = sanitizeText(body.outlet, 100) || "Corporate Desk";
        const message = sanitizeText(body.message, 1000);

        if (name.length < 2) return sendJson(res, 400, { error: "Please enter a valid full name." });
        if (phone.replace(/\D/g, "").length < 8) return sendJson(res, 400, { error: "Please enter a valid phone number." });
        if (message.length < 4) return sendJson(res, 400, { error: "Please enter your garment or showroom enquiry details." });

        const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
        const refCode = `BLC-ENQ-${new Date().getFullYear()}-${suffix}`;
        const now = new Date().toISOString();
        const info = db
          .prepare("INSERT INTO enquiries (ref_code, name, phone, email, outlet, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .run(refCode, name, phone, email, outlet, message, now);

        return sendJson(res, 201, {
          ok: true,
          id: Number(info.lastInsertRowid),
          refCode,
          outlet,
          status: "Pending",
          createdAt: now
        });
      }

      if (pathname === "/api/shortlists" && req.method === "POST") {
        const body = await readJsonBody(req);
        const itemsReq = Array.isArray(body.items) ? body.items : [];
        if (!itemsReq.length || itemsReq.length > 50) {
          return sendJson(res, 400, { error: "Shortlist must contain between 1 and 50 pieces." });
        }

        const getVar = db.prepare("SELECT * FROM products WHERE variant_id = ?");
        const resolved = [];
        let subtotalInr = 0;

        for (const row of itemsReq) {
          const vid = Number(row.id);
          const qty = Number.isInteger(Number(row.quantity)) ? Math.max(1, Math.min(20, Number(row.quantity))) : 1;
          const found = Number.isSafeInteger(vid) ? getVar.get(vid) : null;
          if (!found) return sendJson(res, 400, { error: `Unknown variant ID: ${row.id}` });
          subtotalInr += found.price_inr * qty;
          resolved.push({
            id: found.variant_id,
            name: found.name,
            category: found.category,
            size: found.size_label,
            price: found.price_inr,
            quantity: qty,
            image: found.image_path
          });
        }

        const customerName = sanitizeText(body.customerName, 80);
        const customerPhone = sanitizeText(body.customerPhone, 24);
        const preferredOutlet = sanitizeText(body.preferredOutlet, 100) || "Shree Choudhary Emporium — Bank More";
        const shareCode = `BLC-BAG-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        const now = new Date().toISOString();

        db.prepare(
          "INSERT INTO shortlists (share_code, customer_name, customer_phone, preferred_outlet, items_json, subtotal_inr, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
        ).run(shareCode, customerName, customerPhone, preferredOutlet, JSON.stringify(resolved), subtotalInr, now);

        return sendJson(res, 201, {
          ok: true,
          shareCode,
          subtotalInr,
          preferredOutlet,
          items: resolved,
          createdAt: now
        });
      }

      if (pathname.startsWith("/api/shortlists/") && req.method === "GET") {
        const code = sanitizeText(pathname.slice("/api/shortlists/".length), 32).toUpperCase();
        const row = db.prepare("SELECT * FROM shortlists WHERE share_code = ?").get(code);
        if (!row) return sendJson(res, 404, { error: "Shortlist code not found." });
        return sendJson(res, 200, {
          shareCode: row.share_code,
          customerName: row.customer_name,
          preferredOutlet: row.preferred_outlet,
          subtotalInr: row.subtotal_inr,
          items: JSON.parse(row.items_json),
          createdAt: row.created_at
        });
      }

      // Admin Staff API (requires staff key header)
      if (pathname.startsWith("/api/admin/")) {
        if (!isAuthorizedAdmin(req)) {
          return sendJson(res, 401, { error: "Unauthorized staff credentials." });
        }

        if (pathname === "/api/admin/overview" && req.method === "GET") {
          const enquiries = db.prepare("SELECT * FROM enquiries ORDER BY id DESC LIMIT 100").all();
          const shortlists = db.prepare("SELECT * FROM shortlists ORDER BY id DESC LIMIT 100").all().map((s) => ({
            ...s,
            items: JSON.parse(s.items_json)
          }));
          const outlets = db.prepare("SELECT * FROM outlets ORDER BY id ASC").all();
          return sendJson(res, 200, { ok: true, enquiries, shortlists, outlets });
        }

        if (pathname.startsWith("/api/admin/enquiries/") && req.method === "PATCH") {
          const id = Number(pathname.slice("/api/admin/enquiries/".length));
          const body = await readJsonBody(req);
          const allowed = new Set(["Pending", "Contacted", "Resolved"]);
          if (!Number.isInteger(id) || !allowed.has(body.status)) {
            return sendJson(res, 400, { error: "Invalid enquiry ID or status." });
          }
          const resUpd = db.prepare("UPDATE enquiries SET status = ? WHERE id = ?").run(body.status, id);
          if (!resUpd.changes) return sendJson(res, 404, { error: "Enquiry not found." });
          return sendJson(res, 200, { ok: true, id, status: body.status });
        }

        if (pathname.startsWith("/api/admin/outlets/") && req.method === "PATCH") {
          const id = sanitizeText(pathname.slice("/api/admin/outlets/".length), 10);
          const body = await readJsonBody(req);
          const status = sanitizeText(body.status, 32);
          if (!status) return sendJson(res, 400, { error: "Status required." });
          const resUpd = db.prepare("UPDATE outlets SET status = ? WHERE id = ?").run(status, id);
          if (!resUpd.changes) return sendJson(res, 404, { error: "Outlet not found." });
          return sendJson(res, 200, { ok: true, id, status });
        }
      }

      return sendJson(res, 404, { error: "API route not found." });
    } catch (err) {
      return sendJson(res, 400, { error: err?.message || "Bad request" });
    }
  }

  // Safe Static File Delivery
  const relPath = pathname === "/" ? "/index.html" : pathname;
  if (BLOCKED_PREFIXES.some((prefix) => relPath === prefix || relPath.startsWith(prefix + "/"))) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  const resolvedFile = path.resolve(ROOT_DIR, "." + relPath);
  if (!resolvedFile.startsWith(ROOT_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(resolvedFile, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(resolvedFile).toLowerCase();
    const mime = MIME_TYPES[ext] || "application/octet-stream";
    const cache = ext === ".webp" || ext === ".png" || ext === ".svg" ? "public, max-age=86400" : "no-cache";
    res.writeHead(200, { "Content-Type": mime, "Cache-Control": cache });
    fs.createReadStream(resolvedFile).pipe(res);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`BLC Impex Flagship + SQLite API listening on http://localhost:${PORT}/`);
  });
}

module.exports = { server, db };
