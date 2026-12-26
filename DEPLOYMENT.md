# Deploying to Plesk (Node.js)

The app runs as a Node.js app, the same way as DayTask: Astro's standalone server at `dist/server/entry.mjs`.

## Build

```sh
npm ci
npm test && npm run check
npm run build
```

## First-time Plesk setup

1. In Plesk, open the domain and go to **Node.js**. Enable it with Node **22.12 or newer**.
2. Upload `dist/`, `package.json` and `package-lock.json` to the application root (for example `/httpdocs`), via Git or SFTP.
3. Set:
   - **Application root**: the folder you uploaded to
   - **Document root**: `dist/client`
   - **Application startup file**: `dist/server/entry.mjs`
   - **Application mode**: `production`
4. Click **NPM install** (installs runtime dependencies; dev dependencies are not needed).
5. Click **Restart App** and open the site.

Plesk supplies `PORT`; the server reads it automatically.

## Updating

Build locally, upload the new `dist/`, then **Restart App**. Run **NPM install** again only if `package.json` changed.

Visitors get the new version on their next visit: the service worker fetches pages from the network first and only falls back to its cache when offline. If you change files in `public/` (icons, manifest), bump `CACHE` in `public/sw.js`.

## When accounts are added

Logins will POST forms behind Plesk's HTTPS proxy. Add the domain to `security.allowedDomains` in `astro.config.mjs` (see DayTask's config) so Astro's same-origin check passes.
