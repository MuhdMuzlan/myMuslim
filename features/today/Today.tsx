import Link from "next/link";
import { ArrowRight, BookOpen, Clock3 } from "lucide-react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { usePosition } from "../reader/usePosition";
import type { Schedule } from "../prayer-times/Prayer";
import s from "./Today.module.css";

export function Today({
  next,
  mount,
}: {
  next: Schedule["next"];
  mount: (target: HTMLDivElement | null) => void;
}) {
  const { position, saved } = usePosition();
  return (
    <aside className={s.card} aria-label="Today">
      <div className={s.title}>
        <h3>Today</h3>
        {next && (
          <Link href="/prayer-times">
            <Clock3 size={15} />
            {next.index < 0 ? "Tomorrow" : "Next"} · {next.name} {next.at}
          </Link>
        )}
      </div>
      <Link className={s.resume} href="/read">
        <BookOpen size={18} />
        <span>
          {saved ? "Resume reading" : "Start reading"}
          <b>
            {chapterCatalog[(position?.chapter ?? 1) - 1].name} · Ayah{" "}
            {position?.verse ?? 1}
          </b>
        </span>
        <ArrowRight size={16} />
      </Link>
      <div ref={mount} className={s.tasks} />
    </aside>
  );
}
