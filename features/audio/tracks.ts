export const voices = [
  {
    name: "Mishary Alafasy",
    code: "mishary-alafasy/r1",
    base: "https://server8.mp3quran.net/afs/",
    ayah: "Alafasy_128kbps",
  },
  {
    name: "Saad Al-Ghamdi",
    code: "saad-ghamdi/r1",
    base: "https://server7.mp3quran.net/s_gmd/",
    ayah: "Ghamadi_40kbps",
  },
  {
    name: "Saud Al-Shuraim",
    code: "saud-shuraim/r1",
    base: "https://server7.mp3quran.net/shur/",
    ayah: "Saood_ash-Shuraym_128kbps",
  },
  {
    name: "Abu Bakr Al-Shatri",
    code: "abubakr-shatri/r1",
    base: "https://server11.mp3quran.net/shatri/",
    ayah: "Abu_Bakr_Ash-Shaatree_128kbps",
  },
] as const;
export type Track = { chapter: number; voice: number };
export const trackKey = (t: Track) => voices[t.voice].code + ":" + t.chapter;
export function validTrack(t: Track) {
  return (
    Number.isInteger(t?.chapter) &&
    t.chapter >= 1 &&
    t.chapter <= 114 &&
    Number.isInteger(t.voice) &&
    !!voices[t.voice]
  );
}
export function stream(t: Track) {
  if (!validTrack(t)) throw Error("Invalid track");
  return voices[t.voice].base + String(t.chapter).padStart(3, "0") + ".mp3";
}
export function formatSize(n: number) {
  return (n / 1048576).toFixed(1) + " MB";
}
export function missingTracks(tracks: Track[], saved: { key: string }[]) {
  const known = new Set(saved.map((s) => s.key));
  return tracks.filter((t) => {
    const key = trackKey(t);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
}
export function nextTrack(tracks: Track[], current: number, repeat: boolean) {
  if (current < 0 || current >= tracks.length) return undefined;
  return tracks[current + 1] ?? (repeat ? tracks[0] : undefined);
}
