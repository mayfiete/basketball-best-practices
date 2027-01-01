# Basketball best practices

One page for our youth basketball team: the six numbered moves, the 15-minute Build Your Bag recording with the sequences on screen, the rules, practice drills and a spot for videos. No database, no sign-in, nothing to install.

## Run it

You need Node 20 or newer.

    npm run dev     # builds, then serves http://localhost:3000
    npm test        # checks every sequence against content/drills.json, and the server

## Change what's on the page

Everything is in `content/`. Edit a file, push to `main`, and the site updates.

| To change | Edit |
| --- | --- |
| The rules | `content/rules.json`. Two boxes are marked `pending`: team rules and league game rules. Fill in `items` and delete the `pending` line. |
| Practice drills and the home plan | `content/practice.json` |
| The recording | Put the new mp3 in `media/`, replace `content/drills.json` with the one it was made from, then update the file name and `timings` in `content/recording.json`. |
| Videos | `content/videos.json`, as below |
| The site's name and words | `src/page.html` |

`timings` holds the second each set starts, so the page can follow the recording. Without it the recording still plays, but the page doesn't follow along.

A video is either a file in `media/` or the 11-character id from a YouTube link:

    [
      { "title": "Crossover", "file": "crossover.mp4", "about": "Keep it below your knees." },
      { "title": "Behind the back", "youtube": "XXXXXXXXXXX" }
    ]

GitHub refuses files over 100 MB, so put long videos on YouTube as unlisted.

The page is public once it's deployed. Keep players' names, photos, rosters, practice places and schedules off it.

## Put it on Railway

1. Open Railway and create a new project.
2. Choose **+ New**, then **GitHub Repo**, and pick `mayfiete/basketball-best-practices`. If it isn't listed, give Railway's GitHub app access to it.
3. Railway runs `npm run build` and `npm start` from `package.json` by itself.
4. In the service, open **Settings**, then **Networking**, and generate a domain.

Every push to `main` deploys again.

The fonts are Barlow and Barlow Condensed, under the SIL Open Font License in `src/fonts/LICENSE`.
