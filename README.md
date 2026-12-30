# sayn.cc

The official site for Sayn and Strange Encounters Sayn: [sayn.cc](https://sayn.cc).

A small Node script builds the site and `.github/workflows/pages.yml` publishes it to GitHub Pages. Pushes to `main` build and publish; pushes to `dev` only build, as a check.

## What is where

- `pages/` — one file per page (home, about, project, links, 404)
- `data/site.js` — site name, header links, community links
- `assets/css/style.css` — all styling; the colors are the variables at the top
- `assets/brand/`, `favicon.ico` — small versions of the Sayn icon
- `scripts/templates.js` — the HTML around every page (head, header, footer)
- `scripts/build.js` — puts it all together into `_site`
- `scripts/indexnow.js` — tells search engines which pages changed

## Previewing on your computer

```bash
node scripts/build.js --serve
```

Then open http://localhost:4000. It rebuilds as you browse, so edit a file and reload.

## Adding a page

Create `pages/name.html` starting with a comment like this, followed by the page's HTML:

```text
<!--
title: Page title
description: One or two sentences saying what the page is. Shown in search results.
url: /name/
-->

<h1>Page title</h1>
```

Add it to `nav` in `data/site.js` if it should be in the header. Only link to pages that exist.

The `<!-- network -->` shortcut becomes the list of community links.

## Search engines

- `sitemap.xml` is generated at build time, with each page's last-commit date. There is no sitemap file in the repository.
- `robots.txt` points crawlers at the sitemap.
- Before publishing, the workflow compares the new build with the live site; after publishing, it submits the pages that differ to IndexNow (Bing, and through it DuckDuckGo).
- The long `.txt` file in the root is the IndexNow key. It is meant to be public and must not be renamed or deleted.
- The old `sayn-icon-*.ico` files in the root are linked from other sites, so keep them.
