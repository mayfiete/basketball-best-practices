# Basketball best practices

One page for our youth basketball team: the six numbered moves, the 15-minute Build Your Bag recording with the sequences on screen, the rules, practice drills, an advanced section players unlock, and a homework form that stays off until you set it up. No database, nothing to install.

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
| The homework form's words, weeks and choices | `content/homework.json` |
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

## The homework form

It's hidden until its settings exist. Players type a code, pick the week, tick what they did and tick that they did it. Players with a parent's permission can add a video of 30 seconds or less. You see it all at `/coach`, behind a password.

What keeps it private:

- A player is only a code. There's no name field and no free text. Keep the list of who has which code on paper or somewhere private, never in this repo.
- Videos go straight from the phone to a private bucket, by a link that works for 20 minutes, for one file, of one video type, at the size the phone declared. The cap is 200 MB, which fits 30 seconds of 4K. You watch through a link that works for 10 minutes.
- The page checks the 30 seconds. Someone determined could skip that check, but not the size cap.
- Videos are deleted after 30 days and entries after 150.

To turn it on, in the same Railway project:

1. Press **Create**, then **Bucket**, pick a US region, and name it `Bucket`.
2. In the bucket's **Settings**, under **Browser access (CORS)**, add the site's address, like `https://your-site.up.railway.app`, and deploy.
3. Make the codes: `npm run codes -- 16` prints 16.
4. In the site's service, open **Variables** and add these. Type the codes and password there, never in the repo or a chat.

       S3_ENDPOINT=${{Bucket.ENDPOINT}}
       S3_REGION=${{Bucket.REGION}}
       S3_BUCKET=${{Bucket.BUCKET}}
       S3_ACCESS_KEY_ID=${{Bucket.ACCESS_KEY_ID}}
       S3_SECRET_ACCESS_KEY=${{Bucket.SECRET_ACCESS_KEY}}
       PLAYER_CODES=the codes, with commas between them
       COACH_PASSWORD=14 characters or more
       VIDEO_CODES=the codes whose parents said yes to video

5. Deploy. The log says `Homework form: on`, or lists what's missing.

Leave `VIDEO_CODES` out and nobody can send a video. `VIDEO_DAYS` changes how long videos are kept, up to 90. Taking a code out of `PLAYER_CODES` stops that player's entries. Changing `COACH_PASSWORD` signs everyone out. Any S3 bucket works, Amazon's included, with its own endpoint and region.

The fonts are Barlow and Barlow Condensed, under the SIL Open Font License in `src/fonts/LICENSE`.
