"use client";
import { useFamilyPosition } from "@/features/family-circle/useFamilyPosition";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import ranges from "@/features/family-circle/ranges.json";
import { write } from "@/features/account/storage";
import { RecitationStudio } from "@/features/studio/RecitationStudio";
import { usePosition } from "@/features/reader/usePosition";
import { chapterCatalog } from "@/lib/quran-data.json";

export default function Studio() {
  return (
    <Suspense>
      <StudioContent />
    </Suspense>
  );
}
function StudioContent() {
  const params = useSearchParams();
  const juz = Number(params.get("juz"));
  const { position } = usePosition();
  const family = useFamilyPosition(juz);
  if (!position || (ranges[juz - 1] && !family.state)) return null;
  const chapter = Number(params.get("chapter"));
  const verse = Number(params.get("verse"));
  const selection =
    Number.isInteger(chapter) &&
    Number.isInteger(verse) &&
    verse > 0 &&
    chapterCatalog[chapter - 1]?.verseCount >= verse
      ? { chapter, verse }
      : (family.state?.position ?? position);
  return (
    <RecitationStudio
      key={selection.chapter + "-" + selection.verse + params.get("mode")}
      selection={selection}
      initialMode={
        params.get("mode") === "hafazan" ? "Hafazan" : "Listen & follow"
      }
      onPractice={() => {
        try {
          write("lastPractice", JSON.stringify(new Date().toISOString()));
        } catch {}
      }}
    />
  );
}
