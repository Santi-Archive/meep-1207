# Our Map

An interactive map of the places we've spent time together. Built with [MapLibre GL](https://maplibre.org/) and free map tiles from [OpenFreeMap](https://openfreemap.org/), using © [OpenStreetMap](https://www.openstreetmap.org/copyright) data.

No build step, no server, no database. It's a static site:

| File         | What it is                                         |
| ------------ | -------------------------------------------------- |
| `places.js`  | All the places, names, dates and categories        |
| `index.html` | Page layout                                        |
| `style.css`  | Look and feel                                      |
| `app.js`     | Map and edit mode                                  |
| `github.js`  | Saves edits to this GitHub repo                    |
| `photos/`    | Photos uploaded from the site                      |

## Editing from the site

1. Open the site and tap **Edit** (bottom of the panel).
2. The first time on each device, it asks for a GitHub token:
   - Go to [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new)
   - **Repository access** → **Only select repositories** → pick this repo
   - **Permissions** → **Contents** → **Read and write**
   - Generate it, copy it, and paste it into the site
3. Now you can:
   - **Add a place**: tap **+ Add place**, then drag the heart (or tap the map) to where it happened
   - **Edit a place**: tap it, then **Edit this place**. You can change the text, category, date and photo, or drag it somewhere else
   - **Delete a place**: open it for editing and tap **Delete**
   - **Settings**: change the title, your names, the "together since" date, and the categories (names and colors)
4. Tap **Done** when you're finished.

Each save is a commit to this repo, so nothing is ever really lost: you can see and undo every change in the repo's history. The live site picks up changes about a minute after a save, and some browsers may keep showing the old version for a few minutes after that.

The token is stored only in that browser. To remove it, go to **Settings** → **Disconnect GitHub on this device**, or delete the token on GitHub.

To let someone else edit (on their phone, for example), either paste the same token into the site on their device, or add them as a collaborator on the repo and have them make their own token.

## Editing by hand

You can still edit `places.js` directly. Each place looks like this:

```js
{
  "title": "First real date",
  "date": "2024-02-24",          // or just "2024-02"
  "category": "date",            // a key from CATEGORIES
  "city": "New York",
  "coords": [-73.9654, 40.7829], // [longitude, latitude]
  "note": "A long walk through the park.",
  "photo": "photos/park.jpg"     // optional
}
```

Saving from the site rewrites the file in a tidy format, so any comments you add by hand will be lost.

## Running it locally

```sh
npx serve .
# or
python -m http.server
```

Edits made while running locally still save to GitHub. Run `git pull` to get them onto your computer.

## Putting it online (GitHub Pages)

Push to GitHub, then go to **Settings → Pages**, choose **Deploy from a branch**, and pick `main` / root. The site will be at `https://<your-username>.github.io/<repo-name>/`.

> Free GitHub Pages needs a public repo, so everything in `places.js` and `photos/` is public. The edit button only works for someone who has a token, but anyone can read the data.
