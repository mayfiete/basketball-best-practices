# Data life cycle

Who creates each record, who can see it, and when it goes away. Every record is in the private bucket.

```mermaid
flowchart LR
  P["<b>Player</b><br/>with a code"]
  C["<b>Coach</b><br/>signed in"]

  practice[("<b>Practice</b><br/>drills and videos")]
  entry[("<b>Homework entry</b>")]
  hwvideo[("<b>Homework video</b>")]
  level[("<b>Level</b>")]
  clip[("<b>Example clip</b>")]
  start[("<b>Clip started</b><br/>and its lock")]

  P -->|"finishes or watches"| practice
  C -->|"marks a drill"| practice
  P -->|"sends"| entry
  P -->|"sends, with permission"| hwvideo
  C -->|"sets"| level
  C -->|"uploads"| clip
  P -->|"presses play"| start
  start -.->|"locks"| clip

  practice --> s1["<b>Seen by</b> that player and Coach"]
  entry --> s2["<b>Seen by</b> Coach only"]
  hwvideo --> s2
  level --> s1
  start --> s4["<b>Seen by</b> Coach, as a count"]
  clip --> s3["<b>Seen by</b> anyone on the site"]

  s1 --> d1["<b>Practice:</b> deleted after 150 days<br/><b>Level:</b> kept until changed, or 150 days<br/>once the code is off the list and practice is gone<br/>Coach can clear a player any time"]
  s2 --> d2["<b>Entry:</b> deleted after 150 days<br/><b>Video:</b> deleted after 30 days, or VIDEO_DAYS<br/>Coach can delete one, or clear a player, any time"]
  s3 --> d3["Kept until Coach<br/>replaces or removes it.<br/><b>Once locked:</b> only a<br/>privacy takedown"]
  s4 --> d4["<b>Who started it:</b> deleted after 150 days<br/><b>The lock:</b> kept as long as the clip"]

  classDef who fill:#dbe4ff,stroke:#2338b8,color:#131a3a
  classDef data fill:#d6f2df,stroke:#1f7a45,color:#131a3a
  classDef seen fill:#fff3d6,stroke:#a8741a,color:#131a3a
  classDef gone fill:#fbdcd5,stroke:#a8290c,color:#131a3a
  class P,C who
  class practice,entry,hwvideo,level,clip,start data
  class s1,s2,s3,s4 seen
  class d1,d2,d3,d4 gone
```

The clean-up runs when the server starts and every 6 hours, whenever the storage settings are there. It keeps going after the coach page or `PLAYER_CODES` are turned off.

## Kept only on the player's phone

```mermaid
flowchart LR
  phone["<b>Player's phone</b>"]
  phone --> a[("<b>Player code</b><br/>player-code, bag-code")]
  phone --> b[("<b>Waiting to send</b><br/>to-send")]
  phone --> c[("<b>Progress</b><br/>workout, bag-progress-1, bag-week")]
  phone --> e[("<b>Favorites</b><br/>favorites")]
  phone --> d[("<b>Offline pages</b><br/>public pages, fonts, icons")]
  b -->|"when there's a signal"| server["<b>Practice records</b><br/>in the bucket"]

  classDef who fill:#dbe4ff,stroke:#2338b8,color:#131a3a
  classDef data fill:#d6f2df,stroke:#1f7a45,color:#131a3a
  class phone who
  class a,b,c,d,e,server data
```
