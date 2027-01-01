// Looks inside an .mp4 or .mov before it's uploaded. It answers two things a phone won't say:
// will it play on other people's devices, and is a location saved in it. The picture and sound aren't touched.
export async function readClip(file) {
  const no = text => Error(text);
  const view = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer());
  const word = (v, at) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));
  // Blank a box and rename it "free", which tells a player to skip it. Its length stays, so nothing else moves.
  const blank = (v, b) => { new Uint8Array(v.buffer, b.body, b.end - b.body).fill(0); [102, 114, 101, 101].forEach((c, i) => v.setUint8(b.at + 4 + i, c)); };
  const unreadable = 'That file isn\'t a video this page can read. Pick one from your camera roll.';
  const head = (v, at, left) => {
    let size = v.getUint32(at), skip = 8;
    if (size === 1 && at + 16 <= v.byteLength) { size = Number(v.getBigUint64(at + 8)); skip = 16; }
    if (size === 0) size = left;
    if (size < skip || size > left) throw no(unreadable);
    return { type: word(v, at + 4), at, size, body: at + skip, end: at + size };
  };
  const inside = (v, from, to) => { const all = []; for (let at = from; at + 8 <= to;) { const b = head(v, at, to - at); all.push(b); at = b.end; } return all; };
  const find = (v, box, ...path) => path.reduce((b, type) => b && inside(v, b.body, b.end).find(x => x.type === type), box);

  const patches = []; // [where, the bytes that go there]
  let moov;
  for (let at = 0, n = 0; at + 8 <= file.size; n++) {
    if (n > 5000) throw no(unreadable);
    const v = await view(at, at + 16), b = head(v, 0, file.size - at);
    if (b.type === 'moov') {
      if (b.size > 60e6) throw no(unreadable);
      moov = await view(at, at + b.size);
      patches.push([at, moov]);
    } else if (['udta', 'meta', 'uuid'].includes(b.type)) {
      if (b.size > 60e6) throw no(unreadable);
      const label = await view(at, at + b.size);
      blank(label, head(label, 0, b.size));
      patches.push([at, label]);
    }
    at += b.size;
  }
  if (!moov) throw no(unreadable);

  const top = inside(moov, head(moov, 0, moov.byteLength).body, moov.byteLength);
  const tracks = top.filter(b => b.type === 'trak').map(t => {
    const kind = find(moov, t, 'mdia', 'hdlr'), list = find(moov, t, 'mdia', 'minf', 'stbl', 'stsd');
    return { t, kind: kind && word(moov, kind.body + 8), codec: list && list.size >= 24 ? word(moov, list.body + 12) : '' };
  });
  const pictures = tracks.filter(t => t.kind === 'vide'), sounds = tracks.filter(t => t.kind === 'soun');
  if (!pictures.length) throw no(unreadable);
  const picture = pictures.find(t => /^avc[13]$/.test(t.codec)), sound = sounds.find(t => t.codec === 'mp4a');
  if (!picture) {
    const hevc = /^(hvc1|hev1|dvh1|dvhe)$/.test(pictures[0].codec);
    throw Object.assign(no(`${hevc ? 'This clip is saved as HEVC, the iPhone\'s High Efficiency format.' : 'This clip is saved in an unusual format.'} Some Android phones and computers can't play that, so it wasn't uploaded.`), { format: true });
  }

  // Keep one picture and one sound everything can play. Blank the rest, and every label: place, phone, date.
  for (const { t, kind, codec } of tracks) {
    if (t === picture.t || (sound ? t === sound.t : kind === 'soun' && codec)) {
      const on = find(moov, t, 'tkhd');
      if (on) moov.setUint8(on.body + 3, moov.getUint8(on.body + 3) | 1);
      for (const b of inside(moov, t.body, t.end)) if (['udta', 'meta'].includes(b.type)) blank(moov, b);
    } else blank(moov, t);
  }
  for (const b of top) if (['udta', 'meta', 'uuid'].includes(b.type)) blank(moov, b);

  const m = top.find(b => b.type === 'mvhd'), long = m && moov.getUint8(m.body) === 1;
  const seconds = m ? (long ? Number(moov.getBigUint64(m.body + 24)) / moov.getUint32(m.body + 20) : moov.getUint32(m.body + 16) / moov.getUint32(m.body + 12)) : 0;

  const parts = [];
  let at = 0;
  for (const [where, v] of patches.sort((a, b) => a[0] - b[0])) { parts.push(file.slice(at, where), v); at = where + v.byteLength; }
  parts.push(file.slice(at));
  return { clip: new Blob(parts, { type: 'video/mp4' }), seconds: Number.isFinite(seconds) ? seconds : 0, sound: sounds.length > 0 };
}
