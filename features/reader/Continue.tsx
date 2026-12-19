import Link from "next/link";
import {
  ArrowRight,
  Brain,
  Clock,
  Headphones,
  BookOpen,
  Mic,
} from "lucide-react";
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
        <div className="reading-cta-row">
          <Link className="primary" href="/read">
            {saved ? "Resume reading" : "Open Quran"}
            <ArrowRight size={16} />
          </Link>
          <Link className="secondary-cta" href="/read?voice=1">
            <Mic size={16} aria-hidden="true" />
            Live recite
          </Link>
        </div>
      </div>
      <div className="reading-actions">
        <Link href="/mushaf">
          <BookOpen size={18} />
          Mushaf
        </Link>
        <Link href="/hafazan">
          <Brain size={18} />
          Hafazan
        </Link>
        <Link href="/audio">
          <Headphones size={18} />
          Audio
        </Link>
        <Link href="/prayer-times">
          <Clock size={18} />
          Prayer
        </Link>
      </div>
    </article>
  );
}
