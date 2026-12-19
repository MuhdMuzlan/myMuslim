import Link from "next/link";
import { ArrowRight, Headphones, GraduationCap, BookOpen } from "lucide-react";
import { usePosition } from "./usePosition";
import { chapterCatalog } from "@/lib/quran-data.json";
export function Continue() {
  const { position, saved } = usePosition();
  const chapter = chapterCatalog[(position?.chapter ?? 1) - 1];
  const verse = position?.verse ?? 1;
  return (
    <article className="box reading">
      <div className="reading-copy">
        <small>
          <BookOpen size={15} />
          {saved ? "Continue reading" : "Start reading"}
        </small>
        <h3>{chapter.name}</h3>
        <p>
          Surah {chapter.id} · Ayah {verse} of {chapter.verseCount}
        </p>
        <Link className="primary" href="/read">
          {saved ? "Resume reading" : "Open Quran"}
          <ArrowRight size={16} />
        </Link>
      </div>
      <div className="reading-actions">
        <Link href="/audio">
          <Headphones size={18} />
          Audio
        </Link>
        <Link href="/mushaf">
          <BookOpen size={18} />
          Mushaf
        </Link>
        <Link href={"/studio?chapter=" + chapter.id + "&verse=" + verse}>
          <Headphones size={18} />
          Practise ayah
        </Link>
        <Link href="/learn">
          <GraduationCap size={19} />
          Lessons
        </Link>
      </div>
    </article>
  );
}

