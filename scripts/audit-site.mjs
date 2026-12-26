import fs from 'node:fs';
import path from 'node:path';
import { site, pagePairs, legacyArticleRoutes } from './content-routes.mjs';

const root = path.resolve('dist');
const htmlFiles = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory() && !full.includes(`${path.sep}markdown`)) walk(full);
    else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(full);
  }
}
walk(root);

const errors = [];
const canonicals = new Set();
const titles = new Set();
const descriptions = new Set();
const required = [/<title>[^<]+<\/title>/i, /<meta name="description" content="[^"]+"/i, /<meta name="robots"/i, /<link rel="canonical" href="https:\/\/revophubs\.com\//i, /hreflang="en"/i, /hreflang="pt-PT"/i, /type="text\/markdown"/i, /type="application\/ld\+json"/i];

for (const file of htmlFiles) {
  const relative = path.relative(root, file).replaceAll('\\','/');
  const source = fs.readFileSync(file, 'utf8');
  for (const expression of required) if (!expression.test(source)) errors.push(`${relative}: missing ${expression}`);
  if (source.includes('RevOpHubs')) errors.push(`${relative}: old brand RevOpHubs remains`);
  if (source.includes('href="/learn.html"') || source.includes('href="/pt/learn.html"')) errors.push(`${relative}: legacy Learn URL remains`);
  if (relative.startsWith('articles/') || relative.startsWith('pt/articles/')) errors.push(`${relative}: editorial content must live under /learn/`);
  const h1Count = (source.match(/<h1[\s>]/gi) || []).length;
  if (h1Count !== 1) errors.push(`${relative}: expected one h1, found ${h1Count}`);
  const title = (source.match(/<title>([^<]+)/)?.[1] || '').replaceAll('&amp;','&');
  const description = (source.match(/<meta name="description" content="([^"]+)"/)?.[1] || '').replaceAll('&amp;','&');
  if (title.length > 60) errors.push(`${relative}: title has ${title.length} characters (max 60)`);
  if (description.length < 70 || description.length > 155) errors.push(`${relative}: description has ${description.length} characters (70–155)`);
  for (const [set, value, label] of [[titles,title,'title'],[descriptions,description,'description']]) { if (set.has(value)) errors.push(`${relative}: duplicate ${label}`); set.add(value); }
  const levels = [...source.matchAll(/<h([1-6])[\s>]/g)].map(match => Number(match[1]));
  if (levels.some((level, index) => index && level - levels[index - 1] > 1)) errors.push(`${relative}: heading level skipped`);
  if (/<h[1-6][^>]*>\s*<\/h[1-6]>/.test(source)) errors.push(`${relative}: empty heading`);
  if (/href="\/[^"]*\.html/.test(source)) errors.push(`${relative}: internal link uses .html`);
  if (/<img(?![^>]*alt="[^"]+")[^>]*>/.test(source)) errors.push(`${relative}: image without alt text`);
  if (!source.includes('property="og:image"')) errors.push(`${relative}: missing og:image`);
  if (source.includes('"@type":"Article"') && !/<div class="ai-note"><p>[^<]+<\/p><\/div><\/div><\/article>\s*<aside/.test(source)) errors.push(`${relative}: AI production note must close the article`);
  const canonical = source.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  if (canonical && canonicals.has(canonical)) errors.push(`${relative}: duplicate canonical ${canonical}`);
  if (canonical) canonicals.add(canonical);
  const markdown = source.match(/<link rel="alternate" type="text\/markdown" href="([^"]+)"/i)?.[1];
  if (markdown && !fs.existsSync(path.join(root, markdown.replace(/^\//, '')))) errors.push(`${relative}: missing Markdown mirror ${markdown}`);
  for (const match of source.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(match[1]); } catch (error) { errors.push(`${relative}: invalid JSON-LD (${error.message})`); }
  }
  for (const match of source.matchAll(/href="(\/[^"]*)"/g)) {
    const href = match[1].split('#')[0].split('?')[0];
    if (!href || href === '/') continue;
    const local = path.join(root, href.replace(/^\//, '').replace(/\/$/, '/index.html'));
    if (!fs.existsSync(local) && !fs.existsSync(`${local}.html`)) errors.push(`${relative}: broken internal link ${href}`);
  }
}

for (const pair of pagePairs) {
  for (const language of ['en','pt']) {
    const relative = language === 'pt' ? pair.ptFile : pair.enFile;
    const routePath = language === 'pt' ? pair.ptPath : pair.enPath;
    const file = path.join(root, relative);
    if (!fs.existsSync(file)) {
      errors.push(`${relative}: expected routed page missing`);
      continue;
    }
    const source = fs.readFileSync(file, 'utf8');
    const expectedCanonical = `${site}${routePath}`;
    if (!source.includes(`<link rel="canonical" href="${expectedCanonical}">`)) errors.push(`${relative}: canonical should be ${expectedCanonical}`);
  }
}

for (const [index, key] of [['learn/index.html','enPath'],['pt/learn/index.html','ptPath']]) {
  const source = fs.readFileSync(path.join(root, index), 'utf8').match(/<main[\s\S]*<\/main>/)[0];
  for (const pair of pagePairs.filter(item => item.type === 'Article')) if (!source.includes(`href="${pair[key]}"`)) errors.push(`${index}: guide missing from the index ${pair[key]}`);
}

const homeSource = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const ptHomeSource = fs.readFileSync(path.join(root, 'pt/index.html'), 'utf8');
for (const [label, source] of [['index.html', homeSource], ['pt/index.html', ptHomeSource]]) {
  if (!source.includes('href="https://revops-hubs.beehiiv.com/?modal=signup"')) errors.push(`${label}: hosted Beehiiv signup CTA missing`);
  if (!source.includes('/research') && label === 'index.html') errors.push(`${label}: Research missing from navigation`);
  if (!source.includes('/pt/research') && label === 'pt/index.html') errors.push(`${label}: Investigação missing from navigation`);
}

const redirectFile = path.join(root, '_redirects');
if (!fs.existsSync(redirectFile)) errors.push('missing _redirects');
else {
  const redirects = fs.readFileSync(redirectFile, 'utf8');
  for (const expected of ['/learn.html /learn/ 301','/pt/learn.html /pt/learn/ 301']) if (!redirects.includes(expected)) errors.push(`_redirects: missing ${expected}`);
  for (const route of legacyArticleRoutes) {
    if (!redirects.includes(`${route.legacyEnPath} ${route.enPath} 301`)) errors.push(`_redirects: missing ${route.legacyEnPath}`);
    if (!redirects.includes(`${route.legacyPtPath} ${route.ptPath} 301`)) errors.push(`_redirects: missing ${route.legacyPtPath}`);
  }
}

const assetsIgnore = fs.readFileSync(path.join(root, '.assetsignore'), 'utf8');
if (assetsIgnore.split(/\r?\n/).some(line => line.trim() === '_headers')) errors.push('.assetsignore must not exclude _headers');

const allText = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const sitemapCount = (allText.match(/<url>/g) || []).length;
if (sitemapCount !== htmlFiles.length) errors.push(`sitemap.xml: expected ${htmlFiles.length} URLs, found ${sitemapCount}`);
for (const requiredFile of ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt', 'feed.xml', '_headers', '_redirects', 'pt/llms.txt', 'pt/llms-full.txt', 'pt/feed.xml']) {
  if (!fs.existsSync(path.join(root, requiredFile))) errors.push(`missing ${requiredFile}`);
}

const typoFiles = [];
function searchTypo(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) searchTypo(full);
    else if (fs.readFileSync(full, 'utf8').includes('revopshubs.com')) typoFiles.push(path.relative(root, full));
  }
}
searchTypo(root);
if (typoFiles.length) errors.push(`old domain remains in: ${typoFiles.join(', ')}`);

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Audit passed: ${htmlFiles.length} HTML pages, ${canonicals.size} unique canonicals, ${sitemapCount} sitemap URLs, clean Learn routes validated.`);
