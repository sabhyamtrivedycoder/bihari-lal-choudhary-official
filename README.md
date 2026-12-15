# Bihari Lal Choudhary — Flagship Website

Unified flagship website for **Bihari Lal Choudhary (Biharilal Choudhary Impex Pvt. Ltd., Est. 1970)** merging:

1. **Flagship Retail Storefront & 3D Atelier Mannequin**: Sticky editorial header with BLC emblem & favicon, Three.js sculpted Atelier Dress-Form Mannequin with draped Banarasi silk stole, Heritage Chronicle since Kendua 1970, Six Apparel Departments, and inline Searchable Store Locator for all 12 Jharkhand outlets.
2. **Try the Look Indian Runway**: Interactive 6-look stage with hotspots, zoom view, inline/bottom-sheet size selector, and INR pricing.
3. **Interactive 3D Brass Clothing Rail**: Champagne-brass rail holding garments edge-on in CSS 3D with lift-off detail inspection and shortlist integration.
4. **Full-Stack Node.js + SQLite Backend & Staff Desk (`server.js`, `admin.html`)**: Zero-dependency REST API backed by `node:sqlite` storing outlets, garment variants, customer enquiries (`POST /api/enquiries`), cloud styling shortlists (`POST /api/shortlists`), and an authenticated showroom desk (`./admin.html`).

## Running Locally (Full-Stack with Backend)

Requires Node.js `>= 22.5.0` (uses built-in `node:sqlite`).

```bash
npm start
```

Open:
- Storefront: `http://localhost:4192/`
- Staff Desk: `http://localhost:4192/admin.html` (default local dev staff key: `blc-dhanbad-1970`; override via `BLC_ADMIN_KEY` env var)

## Cloud Backend Deployment (Render Blueprint)

Deploy `server.js` via `render.yaml`, then connect the GitHub Pages frontend by visiting `?api=https://your-service.onrender.com`.

Live frontend: https://sabhyamtrivedycoder.github.io/bihari-lal-choudhary-official/
