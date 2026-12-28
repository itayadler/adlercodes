# adler.codes

The homepage for my projects. Plain HTML, CSS and JS with no build step, served by GitHub Pages: push to deploy.

Each panel is drawn from its project's own data in `data/`. To refresh it, with Pillow installed and the three repos checked out:

    python3 tools/build-data.py ../hungry ../needledrop-stats ../oldgames

`data/monopol.json` (the board's squares: number, name, price, colour, shares) is fixed and edited by hand.

After changing `style.css`, `app.js` or `data/`, raise the `?v=` number on both links in `index.html`, so browsers don't mix old and new files.

The Last song standing panel has no data file: `app.js` sorts 32 numbers and draws the merges.

To add a project, add a panel to `index.html` and `style.css`, and a drawing for it in `app.js`.
