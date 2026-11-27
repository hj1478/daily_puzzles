# Vendored libraries

Copied unmodified from the npm packages so the site has no CDN dependency.

| Library | Version | Licence | Files |
| --- | --- | --- | --- |
| KaTeX | 0.16.11 | MIT | `katex.min.js`, `katex.min.css`, `fonts/*.woff2` |
| pdf.js (`pdfjs-dist`) | 4.10.38 | Apache-2.0 | `pdf.min.mjs`, `pdf.worker.min.mjs`, `cmaps/`, `standard_fonts/` |

To update: `npm pack katex pdfjs-dist`, unpack, and copy the same files.
