"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ReaderView } from "@/features/reader/ReaderView";
import { useFamilyPosition } from "@/features/family-circle/useFamilyPosition";
import ranges from "@/features/family-circle/ranges.json";
import { chapterCatalog } from "@/lib/quran-data.json";
import { usePosition } from "@/features/reader/usePosition";

export default function Reader() {
  return (
    <Suspense fallback={<p>Opening reader…</p>}>
      <Passage />
    </Suspense>
  );
}
function Passage() {
  const params = useSearchParams();
  const n = Number(params.get("juz"));
  const juz = ranges[n - 1] ? n : 0;
  const [chapter, verse] = (params.get("bookmark") || "")
    .split(":")
    .map(Number);
  const bookmark =
    !juz &&
    Number.isInteger(verse) &&
    verse > 0 &&
    chapterCatalog[chapter - 1]?.verseCount >= verse
      ? { chapter, verse }
      : undefined;
  return (
    <ReaderMode
      bookmark={bookmark}
      key={juz + "-" + params.get("at") + params.get("bookmark")}
      juz={juz}
      at={params.get("at")}
    />
  );
}
function ReaderMode({
  juz,
  at,
  bookmark,
}: {
  bookmark?: { chapter: number; verse: number };
  juz: number;
  at: string | null;
}) {
  const router = useRouter();
  const personal = usePosition();
  const family = useFamilyPosition(juz, at);
  const [jump, setJump] = useState(bookmark);
  const selected = juz ? family.state?.position : (jump ?? personal.position);
  const [message, notify] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(timer);
  }, [message]);
  if (!selected)
    return (
      <p role="status" className="page">
        Opening reader…
      </p>
    );
  return (
    <>
      <ReaderView
        selection={selected}
        juz={juz || undefined}
        familyStatus={family.state?.status}
        onPositionChange={(p) => {
          const ok = juz ? family.save(p) : personal.save(p);
          if (jump) {
            setJump(undefined);
            history.replaceState(history.state, "", "/read");
          }
          if (ok && juz && at)
            router.replace("/read?juz=" + juz, { scroll: false });
          if (!ok)
            notify(
              "Position selected for this visit only. Saving is unavailable.",
            );
          return ok;
        }}
        notify={notify}
        onKaraoke={(p) =>
          router.push(
            "/studio?chapter=" +
              p.chapter +
              "&verse=" +
              p.verse +
              (juz ? "&juz=" + juz : ""),
          )
        }
      />
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  );
}
