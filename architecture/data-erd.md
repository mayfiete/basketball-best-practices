# Data model (ERD)

There are no tables. Each box is a kind of record, and the notes under the diagram say where it really lives.

```mermaid
erDiagram
  PLAYER ||--o{ PRACTICE_RECORD : "practices or watches"
  PLAYER ||--o| PLAYER_LEVEL : "is set to"
  PLAYER ||--o{ HOMEWORK_ENTRY : "turns in"
  HOMEWORK_ENTRY ||--o| HOMEWORK_VIDEO : "may include"
  SKILL ||--o{ PRACTICE_RECORD : "is counted in"
  SKILL ||--o| EXAMPLE_CLIP : "is shown by"
  EXAMPLE_CLIP ||--o| CLIP_LOCK : "is kept by"
  EXAMPLE_CLIP ||--o{ CLIP_START : "was started in"
  PLAYER ||--o{ CLIP_START : "presses play"
  SKILL ||--o| WORKOUT_DRILL : "is practiced as"
  PLAYER ||--o{ WEEKLY_PICK : "gets six a week"
  WORKOUT_DRILL ||--o{ WEEKLY_PICK : "is chosen for"

  PLAYER {
    string code PK "6 to 12 letters and numbers, no name"
    bool may_send_video "from VIDEO_CODES"
  }
  PRACTICE_RECORD {
    string code PK,FK
    string skill PK,FK
    char kind PK "d did it, v watched, c coach marked"
    date day PK
  }
  PLAYER_LEVEL {
    string code PK,FK
    int level "1 to 3, and 1 if never set"
    date since "the day it was set"
  }
  HOMEWORK_ENTRY {
    string id PK "week, code, time, random"
    string code FK
    int week "1 to 7"
    datetime sent_at
    list did "what they ticked"
  }
  HOMEWORK_VIDEO {
    string id PK,FK "same id as its entry"
    file video "mp4, mov, webm or 3gp"
  }
  SKILL {
    string id PK "such as move-3 or mikan"
    string link "pasted video link, or empty"
  }
  EXAMPLE_CLIP {
    string skill PK,FK "a new clip replaces the old"
    string clip_id "time and random"
    file video "mp4"
  }
  CLIP_LOCK {
    string skill PK,FK
    string clip_id PK,FK "no player code"
  }
  CLIP_START {
    string skill PK,FK
    string clip_id PK,FK
    string code PK,FK
    date day PK
  }
  WORKOUT_DRILL {
    string id PK
    string video FK "the SKILL it counts toward"
    string category "Dribbling, Shooting and so on"
    list levels "who can be given it"
  }
  WEEKLY_PICK {
    string code FK
    int level
    int week "starts Monday"
    string drill FK
  }
```

| Record | Where it really lives |
| --- | --- |
| `PLAYER` | Railway variables `PLAYER_CODES` and `VIDEO_CODES` |
| `SKILL` | `content/videos.json` |
| `WORKOUT_DRILL` | `content/workout.json` |
| `PRACTICE_RECORD` | Bucket: `practice/CODE/SKILL/KIND-DATE` |
| `PLAYER_LEVEL` | Bucket: `level/CODE/LEVEL-DATE` |
| `HOMEWORK_ENTRY` | Bucket: `homework/wWEEK/CODE/TIME-RANDOM-WHAT.THEY.DID` |
| `HOMEWORK_VIDEO` | Bucket: `videos/wWEEK/CODE/TIME-RANDOM.mp4` |
| `EXAMPLE_CLIP` | Bucket: `examples/SKILL/TIME-RANDOM.mp4` |
| `CLIP_LOCK` | Bucket: `locked/SKILL/TIME-RANDOM` |
| `CLIP_START` | Bucket: `started/SKILL/TIME-RANDOM/CODE-DATE` |
| `WEEKLY_PICK` | Nowhere. It's worked out each time from the code, the level and the week. |

The coach's leaderboard isn't stored either. It's counted from `PRACTICE_RECORD` each time the page opens. Favorites are only on the player's phone.

For everything in the bucket but videos, the file is empty and its name is the whole record. Nothing enforces these links the way a database would: the server checks each code and skill before it saves.
