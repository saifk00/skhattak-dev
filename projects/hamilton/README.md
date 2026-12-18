# A Year in the Forest

This is a static release for /projects/hamilton/ and /projects/hamilton/explore/.
The source recordings are from [Hamilton Naturalists’ Club](https://archive.org/details/hamiltonbioacousticsfieldrecordings).
The library streams individual MP3s from Internet Archive. Selected listening examples are bundled.
The HTML includes the study methods and photo credits.

## Enable or disable

Comment out the hamilton() entry in astro.config.mjs and rebuild to remove the listing, both routes, scoped headers and data from the output. Restore that line to enable the publication. No Cloudflare bindings or server processes are required. Already distributed files and Git history remain accessible after disabling.

## Maintenance

- The integration adds a build flag for ArchiveList, serves the package in development and copies verified files after a static build. The site directory is the entire public payload. Everything in this repository is public.
- Edit HTML, CSS or browser scripts within site. Keep links under the project prefix. After reviewing the files run `node projects/hamilton/manifest.mjs` to update the integrity inventory. Commit the inventory and the matching files together.
- Run `npm run build`, then `npm run preview`. Check the homepage, a journal article, the opening recording, monthly chart, migration controls, library, timeline, map and Similar calls. Run the Pages emulator against dist to test the response headers.
- Deploy a complete snapshot together. The numeric file IDs in the detection indexes, audio catalogue and sound map must come from the same export. Raw embeddings and the source database stay outside the website.

## Snapshot and format

The 2026 edition covers 292 recording dates. It includes 8,749,825 model predictions across ranks and scores. A single three-second window may contribute multiple predictions.

The worker reads a small index and fetches compressed blocks on demand. Each .bin file contains a gzip stream. Serve it as binary without applying a Content-Encoding header to the inner stream. All columns are unsigned integers, stored one byte plane at a time, least significant first. Offsets and lengths in the library index count rows.

- bird blocks group predictions by species. A 4-byte delta represents file ID times 2,048 plus three-second position. Each slice starts from zero. Next come score in hundred-thousandths (3 bytes), rank (1), and geographic score in ten-thousandths plus one (2). Zero denotes missing geography.
- week blocks cover seven days from January 1, restricted to scores of at least 0.65. They store label, file, position, score minus 65,000, rank and geography with widths 2, 2, 2, 2, 1, 2.
- echo blocks cover groups of 64 source files. A seed table stores delta positions, top labels and counts with widths 4, 2, 1. It precedes sparse reviewed example indexes (1 byte) and cosine scores in hundred-thousandths minus 50,000 (2 bytes). The worker excludes same-date results. Comparisons cover 60 reviewed examples. The map’s three nearest matches are calculated separately within the 9,940-point sample.

Serving requires modern browser support for workers and DecompressionStream. An unavailable source recording can still be opened through the archive link.
