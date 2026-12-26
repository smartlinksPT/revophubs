// Gera as versões Markdown a partir do HTML final, sem dependências externas.
import fs from 'node:fs';
import path from 'node:path';
import { site, pagePairs } from './content-routes.mjs';
const root = path.resolve('dist');
const decode = v => v.replaceAll('&nbsp;',' ').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&');
const inline = v => v.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/g,(m,t,x) => x.trim() ? ` **${x.trim()}** ` : '').replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/g,(m,t,x) => x.trim() ? ` *${x.trim()}* ` : '').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').replace(/\s+([.,;:?!)])/g,'$1').trim();
for (const pair of pagePairs) for (const lang of ['en','pt']) {
  const pt = lang === 'pt';
  const html = fs.readFileSync(path.join(root, pt ? pair.ptFile : pair.enFile),'utf8');
  let body = html.match(/<main[\s\S]*?<\/main>/)[0].replace(/<(script|style|nav|button|aside)\b[\s\S]*?<\/\1>/g,'').replace(/<div class="article-newsletter">[\s\S]*?<\/div>/g,'').replace(/<!--[\s\S]*?-->/g,'');
  body = body.replace(/<table[\s\S]*?<\/table>/g, table => { const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(r => [...r[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map(c => inline(c[1]).replaceAll('|','\\|'))); return rows.length ? `\n\n${rows.map((r,i) => `| ${r.join(' | ')} |${i ? '' : `\n|${' --- |'.repeat(r.length)}`}`).join('\n')}\n\n` : ''; });
  body = body.replace(/<img[^>]*src="([^"]+)"[^>]*alt="([^"]*)"[^>]*>/g,'\n\n![$2]($1)\n\n');
  body = body.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g,(m,n,x) => `\n\n${'#'.repeat(n)} ${inline(x)}\n\n`);
  body = body.replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g,(m,h,x) => /\n\n/.test(x) ? `${x}\n\n[${pt ? 'Abrir' : 'Open'}](${h})\n\n` : ` [${inline(x)}](${h}) `);
  body = body.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/g,(m,x) => `\n- ${inline(x)}`).replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/g,(m,x) => `\n\n> ${inline(x)}\n\n`).replace(/<(strong|b|em|i)\b[^>]*>[\s\S]*?<\/\1>/g,m => ` ${inline(m)} `);
  body = body.replace(/<\/?(p|div|section|article|header|ul|ol|figure|figcaption|label|fieldset|legend|form|span)\b[^>]*>/g,m => /span/.test(m) ? ' ' : '\n\n').replace(/<[^>]+>/g,' ');
  body = decode(body).split('\n').map(l => l.replace(/[ \t]+/g,' ').replace(/ ([.,;:?!)])/g,'$1').trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim();
  const pick = e => decode(html.match(e)[1]);
  const front = `---\ntitle: ${JSON.stringify(pick(/<title>([^<]+)/))}\ndescription: ${JSON.stringify(pick(/<meta name="description" content="([^"]+)"/))}\ncanonical: "${site}${pt ? pair.ptPath : pair.enPath}"\nlanguage: "${pt ? 'pt-PT' : 'en'}"\n---\n\n`;
  const out = path.join(root,(pt ? pair.ptMarkdown : pair.enMarkdown).slice(1));
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.writeFileSync(out, `${front}${body}\n`);
}
console.log(`Built ${pagePairs.length * 2} Markdown mirrors from the final HTML.`);
