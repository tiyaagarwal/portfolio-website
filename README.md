# Tiya Agarwal, portfolio

**Live: [tiya-agarwal-portfolio.vercel.app](https://tiya-agarwal-portfolio.vercel.app/)**

My portfolio: internships, projects, the tools I use and where I used them, and a contact form.

## Stack

Plain HTML, CSS and JavaScript in one file, `index.html`. No build step and no dependencies.

- The typeface is General Sans, from Fontshare.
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
- `img/`: my photo.
- `og.png`: the image shown when the site is shared as a link.
- `Tiya_Agarwal_Resume.pdf`: the résumé linked from the menu.

## License

MIT, see [LICENSE](LICENSE).
