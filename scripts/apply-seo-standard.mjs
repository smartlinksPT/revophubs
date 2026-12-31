import fs from 'node:fs';
import path from 'node:path';
import { pagePairs } from './content-routes.mjs';
import { pages, headings, pageHeadings, facts, seatParagraph } from './seo-content.mjs';
import { exact, phrases, words } from './pt-terms.mjs';

const root = path.resolve('dist');
const esc = v => v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const cap = v => v[0].toUpperCase() + v.slice(1);
// Endereços sem .html: a Cloudflare redireciona /pagina.html para /pagina.
const clean = v => v.replace(/((?:href=|')"?)(\/(?:pt\/)?(?:hubs|fundamentals|ai-revops|ai-tools|tools|research|about|model|assessment|readiness))\.html/g, '$1$2');

const wordRules = words.map(([from,to]) => [new RegExp(`(?<![\\p{L}\\-])(${from})(?![\\p{L}\\-])`, 'giu'), to]);
const sourceTitles = /^\s*(HubSpot|OpenAI|HubSpot Developers|OpenAI Developers|HubSpot Knowledge Base|Salesforce|RevPartners|HubSpot Academy|Winning by Design|Aircall|Gong|Clari|Clay|Zapier|n8n)( Developers| Knowledge Base| Academy)? — /;
function translate(text) {
  const bare = text.trim();
  if (!bare || sourceTitles.test(text) || /^Why AI platforms/.test(bare)) return text;
  if (exact[bare]) return text.replace(bare, exact[bare]);
  for (const [from,to] of phrases) text = text.replaceAll(from,to);
  for (const [expression,to] of wordRules) text = text.replace(expression, (m,_g,offset,whole) => {
    const starts = /^[\s“]*$/.test(whole.slice(0,offset)) || /[.?!:·]\s$/.test(whole.slice(0,offset));
    return /^[A-Z]/.test(m) && starts ? cap(to) : to;
  });
  return text;
}
const textNodes = (html,fn) => html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>)/).map((part,i) => i % 2 ? part : fn(part)).join('');

const note = {
  en:'This article was produced with the support of generative artificial intelligence and reviewed by SmartLinks specialists, namely the author of the article.',
  pt:'Este artigo foi produzido com o apoio de inteligência artificial generativa e revisto por especialistas da SmartLinks, nomeadamente pelo autor do artigo.'
};

// Ligações recíprocas entre o plano de 30 dias e os guias portugueses.
const pilotGuides = new Map([
  ['ai-ready-revenue-system', 'Verificar se os dados e processos estão preparados para a IA'],
  ['workflow-vs-agent', 'Decidir entre um fluxo de trabalho e um agente de IA'],
  ['agent-operating-contract', 'Definir o que o agente pode fazer sem aprovação'],
  ['shadow-agents', 'Identificar agentes que a equipa usa sem supervisão']
]);
const pilotPage = pagePairs.find(p => p.id === 'ai-revops');
function linkPilot(html, pair) {
  if (pair === pilotPage) {
    const links = Array.from(pilotGuides, ([id, label]) => {
      const guide = pagePairs.find(p => p.id === id);
      return `<a href="${guide.ptPath}">${label} →</a>`;
    });
    const section = `<section class="content-section" id="guias-piloto"><div class="shell"><div class="content-title"><h2>Como preparar o piloto de IA em RevOps</h2></div><div class="next-reading-grid">${links.join('')}</div></div></section>`;
    if (!html.includes('id="pilot"') || !html.includes('</main>')) throw new Error('Secção do piloto em falta');
    return html.replace('</main>', section + '</main>');
  }
  if (!pilotGuides.has(pair.id)) return html;
  const grid = '<div class="next-reading-grid">';
  if (!html.includes(grid)) throw new Error('Faltam leituras relacionadas em ' + pair.ptPath);
  const link = `<a href="${pilotPage.ptPath}#pilot">Como testar a IA em RevOps durante 30 dias →</a>`;
  return html.replace(grid, grid + link);
}

for (const pair of pagePairs) for (const lang of ['en','pt']) {
  const pt = lang === 'pt';
  const file = path.join(root, pt ? pair.ptFile : pair.enFile);
  const data = pages[pair.id]?.[lang];
  if (!data) throw new Error(`Falta conteúdo SEO: ${pair.id}/${lang}`);
  let html = fs.readFileSync(file,'utf8');
  if (html.includes('data-seo-standard')) continue;

  // Factos
  for (const [from,to] of facts[lang]) html = html.replaceAll(from,to);
  if (pair.id === 'hubspot-pricing-credits-emea') {
    const old = pt ? /<p>Há também uma mudança importante nos seats\.[\s\S]*?<\/p>/ : /<p>Seats change as well\.[\s\S]*?<\/p>/;
    if (!old.test(html)) throw new Error('Parágrafo dos seats não encontrado');
    html = html.replace(old, seatParagraph[lang]);
  }

  // Índice de guias: o artigo dos preços HubSpot não tinha entrada
  if (pair.id === 'learn') {
    const marker = pt ? '<a class="resource-card" href="/pt/learn/divida-semantica-crm/">' : '<a class="resource-card" href="/learn/semantic-debt/">';
    if (!html.includes(marker)) throw new Error('Índice de guias: cartão de referência não encontrado');
    const card = pt
      ? '<a class="resource-card" href="/pt/learn/hubspot-pricing-creditos-emea/"><span class="resource-meta">CRM · HubSpot · 11 min</span><h3>Preços HubSpot 2026: como funcionam os seats e os créditos</h3><p>O que inclui cada edição na EMEA, quanto custa um crédito extra e o que muda para RevOps.</p><span class="card-action">Ler artigo →</span></a>'
      : '<a class="resource-card" href="/learn/hubspot-pricing-credits-emea/"><span class="resource-meta">CRM · HubSpot · 11 min</span><h3>HubSpot pricing 2026: how seats and credits work</h3><p>What each edition includes in EMEA, what an extra credit costs and what changes for RevOps.</p><span class="card-action">Read article →</span></a>';
    html = html.replace(marker, card + marker);
  }

  // Subtítulos
  const map = { ...headings[lang], ...(pageHeadings[pair.id]?.[lang] || {}) };
  html = html.replace(/<h2([^>]*)>([^<]*)<\/h2>/g, (all,attrs,text) => map[text.trim()] ? `<h2${attrs}>${map[text.trim()]}</h2>` : all);
  html = html.replace(/<h2([^>]*)><\/h2>/g, `<h2$1>${pt ? 'Resultado' : 'Result'}</h2>`);
  // Blocos que não são secções do conteúdo deixam de ser títulos
  html = html.replace(/<h2>((?:Uma ideia útil\. Um sistema para melhorar|One useful idea\. One system to improve)\.)<\/h2>/g, '<p class="newsletter-title">$1</p>');
  html = html.replace(/<h3>((?:Tese|Princípio) RevOpsHubs|RevOpsHubs (?:thesis|principle))<\/h3>/gi, '<p class="thesis-label">$1</p>');
  html = html.replace(/<aside class="article-aside">[\s\S]*?<\/aside>/g, aside => aside.replace(/<h3>/g,'<p class="aside-title">').replace(/<\/h3>/g,'</p>'));

  if (pt) html = html.replace(/<body[\s\S]*<\/body>/, body => textNodes(body, translate)
    .replace(/(por isso que <a[^>]*>)A preparação/g,'$1a preparação').replace(/(sobre <a[^>]*>)Dívida/g,'$1dívida').replace(/ no (<strong>relatórios)/g,' nos $1'));

  // Título, descrição, H1 e resposta direta
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(data.t)}</title>`).replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(data.d)}">`);
  if (data.h1) {
    const old = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1].trim();
    html = html.replace(/(<h1[^>]*>)[\s\S]*?<\/h1>/, `$1${esc(data.h1)}</h1>`);
    // A frase original do autor passa para a introdução, exceto quando repetiria o novo título
    const keep = !['about','what-is-revops','revenue-system'].includes(pair.id);
    if (keep) html = html.replace(/(<p class="(?:page-intro|article-deck)">)/, `$1${old}${/[.?!]$/.test(old) ? '' : '.'} `);
  }
  if (data.s) {
    const box = `<div class="answer-box"><p><strong>${pt ? 'Em resumo' : 'In short'}:</strong> ${esc(data.s)}</p></div>`;
    html = html.includes('<div class="article-body">') ? html.replace('<div class="article-body">', `<div class="article-body">${box}`) : html.replace(/(<p class="page-intro">[\s\S]*?<\/p>)/, `$1${box}`);
    if (!html.includes('class="answer-box"')) throw new Error(`Sem lugar para o resumo: ${pair.id}/${lang}`);
  }
  // Aviso de produção com IA: último elemento do artigo
  if (pair.type === 'Article') {
    const end = /<\/div>\s*<\/article>(?=\s*<aside class="article-aside">)/;
    if (!end.test(html)) throw new Error(`Fim do artigo não encontrado: ${pair.id}/${lang}`);
    html = html.replace(end, `<div class="ai-note"><p>${note[lang]}</p></div></div></article>`);
  }
  if (pt) html = linkPilot(html, pair);
  html = clean(html).replace('</head>', '<link rel="stylesheet" href="/seo-standard.css" data-seo-standard></head>');
  fs.writeFileSync(file, html);
}

for (const name of ['app.js','semantic-debt-audit.js']) {
  const file = path.join(root,name);
  let js = clean(fs.readFileSync(file,'utf8')).replace(/(\$\{localePrefix\}\/(?:model|readiness|assessment))\.html/g,'$1');
  if (name === 'app.js') for (const pair of pagePairs.filter(p => p.legacyFile)) js = js.replaceAll(`'/pt/articles/${pair.legacyFile}'`,`'${pair.ptPath}'`).replaceAll(`'/articles/${pair.legacyFile}'`,`'${pair.enPath}'`);
  else js = js.replace("ownership:'Ownership',transition:'Transition Logic',source:'Source of Truth'} : {","ownership:'Responsabilidade',transition:'Regras de transição',source:'Fonte de verdade'} : {").replace('Atribua um owner nominal para','Atribua um responsável identificado para').replace('workflows, imports e integrações','workflows, importações e integrações');
  fs.writeFileSync(file,js);
}

fs.writeFileSync(path.join(root,'seo-standard.css'), `.answer-box{border-left:3px solid var(--blue);background:var(--white);padding:20px 24px;margin:28px 0 34px;max-width:760px}.answer-box p,.article-body .answer-box p{margin:0;font-size:1.05rem;line-height:1.65}
.library-hero h1,.page-hero h1{text-wrap:balance}
.thesis-label,.article-body .thesis-label{font-size:1.2rem;font-weight:700;margin:36px 0 12px}
.newsletter-title,.article-newsletter>p.newsletter-title:not(.card-kicker):not(.newsletter-note){font:500 2rem/1.05 var(--serif);color:var(--ink);margin:0 0 10px}
.brief-card p.newsletter-title{font:500 1.9rem/1.08 var(--serif)!important;color:var(--ink)!important;margin:0 0 12px!important}
.article-aside .aside-title{font-size:.72rem;font-weight:700;color:var(--ink);text-transform:uppercase;letter-spacing:.09em;margin:0 0 14px}
.ai-note{margin-top:64px;background:#eef0f4;border:1px solid var(--line);border-radius:6px;padding:20px 24px}.article-body .ai-note p{margin:0;font-size:.95rem;line-height:1.6;color:#3c424c}
`);

const redirects = path.join(root,'_redirects');
const rows = pagePairs.flatMap(p => [p.enPath,p.ptPath]).filter(p => !p.endsWith('/')).map(p => `${p}.html ${p} 301`);
fs.appendFileSync(redirects, `\n# Endereços antigos com .html\n${rows.join('\n')}\n`);
console.log(`Applied the SmartLinks SEO/AEO standard to ${pagePairs.length * 2} pages.`);
