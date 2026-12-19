import test from "node:test";
import assert from "node:assert/strict";
import {
  voices,
  stream,
  trackKey,
  validTrack,
  missingTracks,
  nextTrack,
} from "../features/audio/tracks.ts";

test("Each of the 114 surahs has a distinct track and stream per reciter", () => {
  const tracks = voices.flatMap((_, voice) =>
    Array.from({ length: 114 }, (_, i) => ({ chapter: i + 1, voice })),
  );
  assert.equal(new Set(tracks.map(stream)).size, 456);
  assert.equal(new Set(tracks.map(trackKey)).size, 456);
  assert.ok(
    tracks.every(
      (t) =>
        validTrack(t) &&
        /^https:\/\/server\d+\.mp3quran\.net\/.+\/\d{3}\.mp3$/.test(stream(t)),
    ),
  );
  for (const t of [
    null,
    { chapter: 0, voice: 0 },
    { chapter: 115, voice: 1 },
    { chapter: 1, voice: -1 },
    { chapter: 1.5, voice: 0 },
  ])
    assert.throws(() => stream(t));
});

const a = { chapter: 112, voice: 1 },
  b = { chapter: 112, voice: 0 },
  c = { chapter: 1, voice: 2 };
test("Playlist downloads skip completed tracks without skipping other reciters", () => {
  assert.deepEqual(missingTracks([a, b, c, b], [{ key: trackKey(a) }]), [b, c]);
  assert.deepEqual(
    missingTracks(
      [a, b],
      [a, b].map((t) => ({ key: trackKey(t) })),
    ),
    [],
  );
});
test("Advance respects the current order, removal, repeat and end of queue", () => {
  assert.equal(nextTrack([a, b, c], 0, false), b);
  assert.equal(nextTrack([c, b, a], 1, true), a);
  assert.equal(nextTrack([a, b], 1, false), undefined);
  assert.equal(nextTrack([a, b], 1, true), a);
  assert.equal(nextTrack([a], 0, true), a);
  assert.equal(nextTrack([a, b], -1, true), undefined);
  assert.equal(nextTrack([], 0, true), undefined);
});
