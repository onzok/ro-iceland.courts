# Reykjavík District Court website (ro-Iceland)

A static site. No build step.

## Put it online with GitHub Pages
1. Create a repository and upload everything in this folder (keep the `.github` folder).
2. Settings > Pages > Source: "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Settings > Actions > General > Workflow permissions: "Read and write permissions".
4. Your site appears at `https://<username>.github.io/<repository>/`.

## Edit it
- Court details: `index.html` (replace the `[bracketed]` text).
- Releases: `data/releases.json`.
- Dockets: edit the Trello board. The Trello board must stay **public** (Board menu > Change visibility).
- Docket list names are matched on "alexander zok" and "jim hacker". Change them in `js/app.js` if the lists are renamed.
