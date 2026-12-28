# Tiya Agarwal, portfolio

**Live: [tiya-agarwal-portfolio.vercel.app](https://tiya-agarwal-portfolio.vercel.app/)**

My portfolio: internships, projects, the tools I use and where I used them, and a contact form.

## Stack

Plain HTML, CSS and JavaScript. The page is one file, `index.html`, with no build step and no dependencies.

- The typeface is General Sans, from Fontshare.
- `js/raftsim.js` is the real [raftreplay](https://github.com/tiyaagarwal/raftreplay) source (renamed from raftsim) with the types removed and two hooks added so the page can draw messages. Visitors can crash its servers.
- `img/repguard.mp4` is a clip of the real RepGuard prototype, cropped and without sound.
- The RepGuard demo runs the same decision trees as the [firmware](https://github.com/tiyaagarwal/RepGuard), on simulated reps.
- When the page opens, the name breaks into small pieces and comes back together. After that nothing moves until you click it.
- The section colors come from the photos.
- The intro is skipped for anyone who asks their device for reduced motion.
- The contact form posts to [Formspree](https://formspree.io).
- `data/contributions.json` holds my GitHub activity and pull requests. A GitHub Action refreshes it every day with `scripts/contributions.mjs`.

## Deployment

Deploys automatically to [Vercel](https://vercel.com/) on push to `main`.

## Local development

The site above is what's live — this is only for previewing edits before
pushing. No build or install step is required. Serve the directory with any
static file server, e.g.:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Files

- `index.html`: the whole site.
- `img/`: photos, a project screenshot, a certificate and the RepGuard clip.
- `og.png`: the image shown when the site is shared as a link.
- `Tiya_Agarwal_Resume.pdf`: the résumé linked from the menu.

## License

MIT, see [LICENSE](LICENSE).
