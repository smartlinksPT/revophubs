# RevOpsHubs

RevOpsHubs is a SmartLinks initiative for practical Revenue Operations knowledge, research and tools.

## Editorial URLs

Editorial content lives under **Learn**.

- English hub: `/learn/`
- Portuguese hub: `/pt/learn/`
- English articles: `/learn/<english-slug>/`
- Portuguese articles: `/pt/learn/<slug-localizado>/`
- Portuguese is the original editorial version; English is localized for an international B2B audience.
- Legacy `/learn.html` and `/articles/...` URLs permanently redirect to the corresponding Learn routes.

Examples: `/learn/what-is-a-revenue-system/` and `/pt/learn/o-que-e-um-revenue-system/`.

## Editorial rule

Before adding a new article, check it against existing Learn content to avoid topic and search-intent overlap. Prefer improving an existing piece when the intended query or reader decision is substantially the same.

Portuguese is written as the editorial source, with natural PT-PT language and only necessary industry terms left in English. English is then localized for an international B2B audience rather than translated literally.

## SEO/AEO standard

`scripts/seo-content.mjs` holds the title, description, H1 and opening answer of every page in both languages. `scripts/pt-terms.mjs` holds the PT-PT terminology. The build fails if a page breaks the standard: title over 60 characters, description outside 70–155, duplicates, skipped or empty headings, `.html` links, missing alt text or missing AI production note. Change `updated` only when the content has really been revised.

## Build

Cloudflare builds with `npm run build` and deploys `dist/` as static assets.
