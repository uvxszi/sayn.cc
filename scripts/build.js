// Builds the site into _site, the folder GitHub Pages publishes.
//
//   node scripts/build.js                    build once
//   node scripts/build.js --serve            build, then preview at http://localhost:4000 (rebuilds as you browse)
//
// What goes in:
//   pages/*.html      one file per page: a comment with title, description and url, then the page's HTML
//   data/site.js      site name, header links, community links
//   assets/, CNAME, robots.txt and the other files in the root are copied as they are
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const out = path.join(root, '_site');
const args = process.argv.slice(2);

const NOT_PUBLISHED = ['_site', 'scripts', 'pages', 'data', 'node_modules', 'README.md'];

// Load a project file fresh each time, so --serve picks up edits.
const load = (file) => {
  const full = require.resolve(path.join(root, file));
  delete require.cache[full];
  return require(full);
};

const today = new Date().toISOString().slice(0, 10);
// The date of the last commit that touched any of these files.
const lastChanged = (...sources) => {
  try {
    return execFileSync('git', ['log', '-1', '--format=%cs', '--'].concat(sources), { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || today;
  } catch (error) {
    return today;
  }
};

// A page file starts with a comment holding "key: value" lines; the rest is the page's HTML.
function readPage(file) {
  const text = fs.readFileSync(path.join(root, 'pages', file), 'utf8').replace(/\r\n/g, '\n');
  const match = /^\s*<!--\n([\s\S]*?)\n-->\n?/.exec(text);
  if (!match) throw new Error('pages/' + file + ' must start with a <!-- ... --> block giving title, description and url.');
  const page = { file: 'pages/' + file, content: text.slice(match[0].length) };
  for (const line of match[1].split('\n')) {
    const at = line.indexOf(':');
    if (at > 0) page[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  for (const key of ['title', 'description', 'url']) {
    if (!page[key]) throw new Error('pages/' + file + ' is missing "' + key + ':" in its opening comment.');
  }
  return page;
}
function build() {
  const site = load('data/site.js');
  const T = load('scripts/templates.js');

  // 1. Start from a copy of everything that is published as it is.
  fs.rmSync(out, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  fs.mkdirSync(out);
  for (const name of fs.readdirSync(root)) {
    if (name.startsWith('.') || name.startsWith('_') || NOT_PUBLISHED.includes(name)) continue;
    fs.cpSync(path.join(root, name), path.join(out, name), { recursive: true });
  }

  const sitemap = [];
  const write = (url, html) => {
    const file = path.join(out, url.endsWith('/') ? url + 'index.html' : url);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
  };

  // 4. The pages in pages/.
  const pages = fs.readdirSync(path.join(root, 'pages')).filter((file) => file.endsWith('.html')).map(readPage);
  for (const page of pages) {
    const content = page.content
      .replace(/<!--\s*network\s*-->/g, T.networkItems().trim());
    write(page.url, T.layout({
      url: page.url,
      title: page.title,
      seoTitle: page.seo_title,
      description: page.description,
      robots: page.robots,
      bodyClass: page.body_class,
      data: page.url === '/' ? T.websiteData(page.description) : null,
    }, content));
    if (page.robots !== 'noindex') sitemap.unshift({ url: page.url, lastmod: lastChanged(page.file) });
  }

  sitemap.sort((x, y) => x.url.split('/').length - y.url.split('/').length || x.url.localeCompare(y.url));
  const xml = sitemap.map((entry) => '  <url>\n    <loc>' + T.esc(T.absolute(entry.url)) + '</loc>\n    <lastmod>' + entry.lastmod + '</lastmod>\n'
    + '  </url>\n').join('');
  fs.writeFileSync(path.join(out, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset\n  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + xml + '</urlset>\n');

  return sitemap.length;
}

console.log('Built _site: ' + build() + ' pages in the sitemap for ' + load('data/site.js').url);

// Local preview: serves _site the way GitHub Pages does, rebuilding when a page is opened
// after something in the project has changed.
if (args.includes('--serve')) {
  // The newest "last saved" time of anything the site is built from.
  const newest = (dir) => fs.readdirSync(dir, { withFileTypes: true }).reduce((latest, entry) => {
    if (entry.name.startsWith('.') || entry.name === '_site' || entry.name === 'node_modules') return latest;
    const full = path.join(dir, entry.name);
    return Math.max(latest, entry.isDirectory() ? newest(full) : fs.statSync(full).mtimeMs);
  }, 0);
  let builtAt = newest(root);
  const rebuildIfChanged = () => {
    const now = newest(root);
    if (now === builtAt) return;
    build();
    builtAt = now;
  };

  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
  const port = Number(args[args.indexOf('--serve') + 1]) || 4000;
  http.createServer((request, response) => {
    const url = decodeURIComponent(request.url.split('?')[0]);
    const send = (status, file) => {
      response.writeHead(status, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      response.end(fs.readFileSync(file));
    };
    try {
      if (url.endsWith('/') || url.endsWith('.html')) rebuildIfChanged();
      const file = path.join(out, url.endsWith('/') ? url + 'index.html' : url);
      if (file.startsWith(out) && fs.existsSync(file) && fs.statSync(file).isFile()) return send(200, file);
      send(404, path.join(out, '404.html'));
    } catch (error) {
      console.error(error);
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Build error:\n' + error.stack);
    }
  }).listen(port, () => console.log('Preview at http://localhost:' + port + '  (Ctrl+C to stop)'));
}
