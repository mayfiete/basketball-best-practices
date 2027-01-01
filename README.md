# Basketball best practices

One page for our youth basketball team: the six numbered moves, the 15-minute Build Your Bag recording with the sequences on screen, the rules, practice drills, and an advanced section players unlock. No database, no sign-in, nothing to install.

## Run it

You need Node 20 or newer.

    npm run dev     # builds, then serves http://localhost:3000
    npm test        # checks every sequence against content/drills.json, and the server

## Change what's on the page

Everything is in `content/`. Edit a file, push to `main`, and the site updates.

| To change | Edit |
| --- | --- |
| The rules | `content/rules.json`. The team rules box is marked `pending`. Fill in `items` and delete the `pending` line. |
| Practice drills and the home plan | `content/practice.json` |
| The recording | Put the new mp3 in `media/`, replace `content/drills.json` with the one it was made from, then update the file name and `timings` in `content/recording.json`. |
| Example videos | `content/videos.json`, as below |
| The advanced section: what unlocks it, its levels, drills and sources | `content/advanced.json` |
| The site's name and words | `src/page.html` |

`timings` holds the second each set starts, so the page can follow the recording. Without it the recording still plays, but the page doesn't follow along.

## Example videos

Every skill on the page has one line in `content/videos.json`. Paste a link between its quotes and push to `main`:

    "move-3": "https://youtu.be/XXXXXXXXXXX",

It takes any YouTube link, or an https link straight to an `.mp4` or `.webm` hosted somewhere else. An empty line shows "Video coming soon".

Don't put video files in this repo. It's public, and a file stays in its history after you delete it. An unlisted YouTube video can be opened by anyone with the link, and this page is that link.

## The advanced section

It starts locked. A player ticks the basics in `gate`, then each level opens when the `ready` checks of the level before it are ticked. Playing the recording to the end ticks the workout by itself. Ticks are saved only on the player's own device. "Coach: open every level" opens everything on that device, and "Start over" clears it. It's there to motivate, not to keep anyone out.

Each drill credits where Stephen Curry has shown or described it, or says that it's our own step. Keep that up when you add one.

The page is public once it's deployed. Keep players' names, photos, rosters, practice places and schedules off it.

## Put it on Railway

1. Open Railway and create a new project.
2. Choose **+ New**, then **GitHub Repo**, and pick `mayfiete/basketball-best-practices`. If it isn't listed, give Railway's GitHub app access to it.
3. Railway runs `npm run build` and `npm start` from `package.json` by itself.
4. In the service, open **Settings**, then **Networking**, and generate a domain.

Every push to `main` deploys again.

The fonts are Barlow and Barlow Condensed, under the SIL Open Font License in `src/fonts/LICENSE`.
