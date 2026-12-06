# skhattak.dev

Personal site built with [Astro](https://astro.build/). Markdown blog posts
with optional interactive components (React, WebGL, WASM).

## Setup

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # production build → dist/
```

## Writing posts

Each post lives in `src/content/posts/<slug>/`. At minimum, a post needs an
`index.mdx` file with frontmatter:

```mdx
---
title: "My Post Title"
subtitle: "Optional subtitle"        # optional
date: 2026-02-07
tags: ["rust", "compilers"]          # optional
draft: false                         # optional, default false
---

Your markdown content here...
```

### Publishing a standalone HTML document as a post

Self-contained HTML documents (reference manuals, datasheets, anything with
hand-authored SVG figures) can be published without converting them to
markdown. Save the document's `<main>` contents — plus any hidden `<svg><defs>`
marker block it relies on — as `body.html` next to the post's `index.mdx`, drop
its own `<h1>`/deck (the layout renders those from frontmatter), and inline it:

```mdx
---
title: "The Document Title"
subtitle: "Its deck line"
date: 2026-08-15
interactive:
  toc: true
---

import body from './body.html?raw';

<Fragment set:html={body} />
```

Don't carry the document's `<style>` block over. The site's design system in
`src/styles/global.css` already implements the datasheet vocabulary those
documents use — `.tw` table wrappers, `.note`/`.warn`/`.gap`/`.spec` callouts,
`.b b-ok`/`b-obs`/`b-inf`/`b-unk` confidence badges, `.bf` bitfield diagrams,
`figure.fig` + `.figscroll` figures with the `--c1`/`--c2`/`--c3` figure hues,
`.deck`, `.meta-block`, `.cite`, `.foot` — in both light and dark themes.

With `interactive.toc: true`, the sidebar table of contents is built on the
client from the `h2`/`h3` elements in the rendered HTML (ids are generated for
headings that lack them), since raw HTML produces no markdown headings.

### Adding images

Drop images in the post directory and reference them:

```mdx
![alt text](./my-image.png)
```

### Adding interactive components

Create a `.tsx` file in the post directory (or in `src/components/` if shared):

```mdx
import MyDemo from './MyDemo.tsx';

Some explanation text...

<MyDemo client:visible />

More text after the demo...
```

Hydration directives:
- `client:load` — hydrate immediately
- `client:idle` — hydrate when browser is idle
- `client:visible` — hydrate when scrolled into view (best for demos)
- `client:only="react"` — pure client-side, no SSR (use for WebGL/canvas)

### Publishing from anywhere

```bash
./publish.sh ~/projects/my-project/writeup/ my-post-slug
```

This copies the directory into the site, commits, and pushes.

## Deploy

Connected to Cloudflare Pages. Push to `main` → auto-deploy.

- Build command: `npm run build`
- Output directory: `dist`
