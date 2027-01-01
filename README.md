# Basketball best practices

A simple site for our youth basketball team. The home page has the game rules in short and links to five pages: Dribbling, Shooting, Passing, Defense and Cardio. Dribbling has the six numbered moves, the 15-minute Build Your Bag recording with the sequences on screen, drills, and an advanced section players unlock. There's also a private coach page for uploading example videos, and a homework form that stays off until you set it up. No database, nothing to install.

## Run it

You need Node 20 or newer.

    npm run dev     # builds, then serves http://localhost:3000
    npm test        # checks every sequence against content/drills.json, and the server

## Change what's on the page

Everything is in `content/`. Edit a file, push to `main`, and the site updates.

| To change | Edit |
| --- | --- |
| The game rules and what to bring, on the home page | `content/rules.json`. The team rules box is marked `pending`. Fill in `items` and delete the `pending` line. |
| A skill page: its cues, rules and drills | `content/shooting.json`, `passing.json`, `defense.json`, `cardio.json`. `where` is `home` or `practice`. A new drill also needs a line in `content/videos.json`. |
| The cues and rules on the dribbling page | `content/dribbling.json` |
| Dribbling drills and the home plan | `content/practice.json` |
| The recording | Put the new mp3 in `media/`, replace `content/drills.json` with the one it was made from, then update the file name and `timings` in `content/recording.json`. |
| Example videos | `content/videos.json`, as below |
| The homework form's words, weeks and choices | `content/homework.json` |
| The advanced section: what unlocks it, its levels, drills and sources | `content/advanced.json` |
| The other words on the pages | `src/home.html`, `src/dribbling.html`, `src/skill.html` |

`timings` holds the second each set starts, so the page can follow the recording. Without it the recording still plays, but the page doesn't follow along.

## Example videos

Every skill has its own spot. There are two ways to fill it, and an uploaded clip wins over a pasted link.

**Upload a clip.** Open `/coach`, sign in, pick the skill and choose a clip from your phone. It goes straight to your private bucket and shows on the site, with no code change. Replace or remove it there too. It stays until you do.

- It takes an `.mp4` or `.mov` with H.264 video, which plays on iPhone, Android and computers. The page looks inside each clip first. If it's HEVC, the iPhone's High Efficiency format, the page doesn't upload it, and says how to pick it again as Most Compatible.
- 30 seconds or less is easiest to follow, but longer is fine, up to 400 MB.
- The place, phone and date saved in a clip are blanked before it leaves your phone.
- The bucket stays private. The site gives each viewer a link that lasts an hour. Anyone with the site's address can still watch, so no other players on camera without the league's approval.

**Paste a link.** Put a YouTube link, or an https link to an `.mp4` or `.webm`, in `content/videos.json` and push to `main`:

    "move-3": "https://youtu.be/XXXXXXXXXXX",

Don't put video files in this repo. It's public, and a file stays in its history after you delete it.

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

## Turn on the coach page

It needs a private bucket and a password. Until both are there, `/coach` doesn't exist.

With Railway's own storage, in the same project:

1. Press **Create**, then **Bucket**, pick a US region, name it `Bucket`, and deploy.
2. In the bucket's **Settings**, under **Browser access (CORS)**, add the site's address, like `https://your-site.up.railway.app`, and deploy.
3. In the site's service, open **Variables**, add these, and deploy. Type the password there, never in the repo or a chat.

       S3_ENDPOINT=${{Bucket.ENDPOINT}}
       S3_REGION=${{Bucket.REGION}}
       S3_BUCKET=${{Bucket.BUCKET}}
       S3_ACCESS_KEY_ID=${{Bucket.ACCESS_KEY_ID}}
       S3_SECRET_ACCESS_KEY=${{Bucket.SECRET_ACCESS_KEY}}
       COACH_PASSWORD=14 characters or more

The log says `Coach page and example videos: on`, or lists what's missing.

With Amazon S3 instead, make a bucket with public access blocked, and use `S3_ENDPOINT=https://s3.us-east-1.amazonaws.com` and `S3_REGION=us-east-1`, with your own region in both. Its key needs only `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on the bucket's files and `s3:ListBucket` on the bucket. Its CORS rule:

    [{ "AllowedOrigins": ["https://your-site.up.railway.app"], "AllowedMethods": ["POST"], "AllowedHeaders": ["*"] }]

Changing `COACH_PASSWORD` signs everyone out.

## The homework form

It's hidden, and stays hidden until you add `PLAYER_CODES`. The coach page works without it. Players type a code, pick the week, tick what they did and tick that they did it. Players with a parent's permission can add a video of 30 seconds or less. You see it all at `/coach`, behind a password.

What keeps it private:

- A player is only a code. There's no name field and no free text. Keep the list of who has which code on paper or somewhere private, never in this repo.
- Videos go straight from the phone to a private bucket, by a link that works for 20 minutes, for one file, of one video type, at the size the phone declared. The cap is 200 MB, which fits 30 seconds of 4K. You watch through a link that works for 10 minutes.
- The page checks the 30 seconds. Someone determined could skip that check, but not the size cap.
- Videos are deleted after 30 days and entries after 150.

To turn it on, set up the coach page above, then:

1. Make the codes: `npm run codes -- 16` prints 16.
2. In the site's service, open **Variables**, add these, and deploy:

       PLAYER_CODES=the codes, with commas between them
       VIDEO_CODES=the codes whose parents said yes to video

Leave `VIDEO_CODES` out and nobody can send a video. `VIDEO_DAYS` changes how long videos are kept, up to 90. Taking a code out of `PLAYER_CODES` stops that player's entries.

The fonts are Barlow and Barlow Condensed, under the SIL Open Font License in `src/fonts/LICENSE`.
