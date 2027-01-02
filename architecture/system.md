# System

Blue is a browser, orange is our code, green is where data is kept, and gray belongs to someone else.

```mermaid
flowchart TB
  subgraph people["Browsers"]
    player["<b>Player's phone</b><br/>Public pages"]
    coach["<b>Coach's phone</b><br/>/coach, with a password"]
  end
  local[("<b>Saved on the phone</b><br/>Code, progress, favorites, drills<br/>waiting to send, offline pages")]

  subgraph railway["Railway: one Node process"]
    server["<b>server.mjs</b><br/>Pages and files"]
    api["<b>homework.mjs</b><br/>API, sign-in, clean-up"]
    parts["<b>examples.mjs</b> clips<br/><b>practice.mjs</b> practice<br/><b>assign.mjs</b> weekly drills"]
    s3["<b>s3.mjs</b><br/>Signs every storage request"]
    vars[("<b>Railway variables</b><br/>Player codes, password, keys")]
  end

  bucket[("<b>Private bucket</b><br/>Records and videos")]
  youtube["<b>YouTube</b><br/>Pasted video links"]

  subgraph repo["GitHub repo"]
    content[("<b>content/</b><br/>Drills, rules, video links")]
    build["<b>build.mjs</b><br/>Checks it, makes dist/"]
  end

  player <--> local
  player <-->|"pages, practice, homework"| server
  coach <-->|"records, levels, marks"| server
  server -->|"/api/"| api
  api --> parts
  api --> s3
  parts --> s3
  vars --> api
  s3 <-->|"records"| bucket
  player <-->|"videos, by short-lived link"| bucket
  coach <-->|"videos, by short-lived link"| bucket
  player -->|"only when played"| youtube
  content --> build
  build -->|"every push to main"| server

  classDef browser fill:#dbe4ff,stroke:#2338b8,color:#131a3a
  classDef code fill:#ffe0cc,stroke:#d9570f,color:#131a3a
  classDef data fill:#d6f2df,stroke:#1f7a45,color:#131a3a
  classDef other fill:#e8e8ec,stroke:#6b6f80,color:#131a3a
  class player,coach browser
  class server,api,parts,s3,build code
  class local,vars,bucket,content data
  class youtube other
```

Videos never pass through the server. It only signs the upload form or the viewing link.
