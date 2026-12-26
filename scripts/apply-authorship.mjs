import fs from 'node:fs';
import path from 'node:path';
import { pagePairs } from './content-routes.mjs';

const root = path.resolve('dist');
const url = 'https://rui-martins.com/';
const linkedin = 'https://www.linkedin.com/in/ruimartinsblog/';
const person = { '@type':'Person', '@id':url + '#person', name:'Rui Martins', url, sameAs:[linkedin], jobTitle:'CEO', worksFor:{'@id':'https://www.smartlinks.pt/#organization'} };
const links = pt => `<a href="${url}" rel="author">Rui Martins</a>, CEO ${pt ? 'da' : 'of'} SmartLinks · <a href="${linkedin}" rel="external">Rui Martins ${pt ? 'no' : 'on'} LinkedIn</a>`;
const mdLinks = pt => `[Rui Martins](${url}), CEO ${pt ? 'da' : 'of'} SmartLinks · [Rui Martins ${pt ? 'no' : 'on'} LinkedIn](${linkedin})`;
let articles = 0;
for (const pair of pagePairs) {
  for (const lang of ['en','pt']) {
    const pt = lang === 'pt';
    const file = path.join(root, pt ? pair.ptFile : pair.enFile);
    let html = fs.readFileSync(file, 'utf8');
    const article = ['Article','TechArticle'].includes(pair.type);
    const byline = `<p class="article-byline" data-author="rui-martins">${pt ? 'Por' : 'By'} ${links(pt)}</p>`;
    if (article) {
      html = html.replace(/<p[^>]*data-author="rui-martins"[^>]*>[\s\S]*?<\/p>/g, '');
      if (/<p class="article-byline">/.test(html)) {
        html = html.replace(/<p class="article-byline">/, byline + '<p class="article-byline">');
      } else {
        html = html.replace(/<\/h1>/, '</h1>' + byline);
      }
      const dates = html.match(/"datePublished":"([^"]+)","dateModified":"([^"]+)"/);
      const day = value => new Intl.DateTimeFormat(pt ? 'pt-PT' : 'en-GB', { day:'numeric', month:'long', year:'numeric', timeZone:'UTC' }).format(new Date(value));
      const stamp = `<p class="article-byline" data-dates>${pt ? 'Publicado em' : 'Published'} <time datetime="${dates[1]}">${day(dates[1])}</time> · ${pt ? 'Atualizado em' : 'Updated'} <time datetime="${dates[2]}">${day(dates[2])}</time></p>`;
      html = html.replace(/<p class="article-byline"(?: data-dates)?>(?:(?!<\/p>)[\s\S])*<\/p>/, '').replace(byline, byline + stamp);
      html = html.replace(/<meta name="author" content="[^"]*">/g, '<meta name="author" content="Rui Martins">');
      articles++;
    }
    html = html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (all, json) => {
      const data = JSON.parse(json);
      if (!data['@graph']) return all;
      data['@graph'] = data['@graph'].filter(n => n['@id'] !== person['@id']);
      data['@graph'].push(person);
      for (const n of data['@graph']) {
        if (['Article','TechArticle'].includes(n['@type'])) n.author = {'@id':person['@id']};
      }
      return '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
    });
    const attribution = pt
      ? `A RevOpsHubs é uma iniciativa de investigação e educação da SmartLinks, liderada por ${links(pt)}.`
      : `RevOpsHubs is a research and education initiative by SmartLinks, led by ${links(pt)}.`;
    html = html.replace(/(<div class="shell footer-bottom"><span>)[\s\S]*?(<\/span>)/, (_, a, b) => a + attribution + b);
    if (pair.id === 'about') {
      html = html.replace(/<p data-project-author="rui-martins">[\s\S]*?<\/p>/g, '');
      const bio = pt
        ? `A RevOpsHubs é liderada por ${links(pt)}. Rui Martins escreve sobre Revenue Operations, CRM, automação e inteligência artificial aplicada ao crescimento das empresas.`
        : `RevOpsHubs is led by ${links(pt)}. Rui Martins writes about Revenue Operations, CRM, automation and artificial intelligence applied to business growth.`;
      html = html.replace(/(<p class="page-intro">[\s\S]*?<\/p>)/, '$1' + `<p data-project-author="rui-martins">${bio}</p>`);
    }
    fs.writeFileSync(file, html);
    const mdFile = path.join(root, (pt ? pair.ptMarkdown : pair.enMarkdown).replace(/^\//, ''));
    if (fs.existsSync(mdFile) && (article || pair.id === 'about')) {
      let md = fs.readFileSync(mdFile, 'utf8').replace(/\n<!-- author:start -->[\s\S]*?<!-- author:end -->\n/g, '\n');
      const note = `\n<!-- author:start -->\n${article ? (pt ? 'Por' : 'By') : (pt ? 'Projeto liderado por' : 'Project led by')} ${mdLinks(pt)}\n<!-- author:end -->\n`;
      if (/^---\r?\n/.test(md)) md = md.replace(/^(---\r?\n[\s\S]*?\r?\n---)/, '$1' + note);
      else md = note + md;
      fs.writeFileSync(mdFile, md);
    }
  }
}
console.log(`Applied Rui Martins authorship to ${articles} article pages; updated project attribution in both languages.`);
