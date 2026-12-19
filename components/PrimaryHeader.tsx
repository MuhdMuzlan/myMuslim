"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Brain, Clock, MoonStar, Users } from "lucide-react";
import { Account } from "@/features/account/Account";
import { AlertButton } from "@/features/notifications/Notifications";

const sections = [
  ["quran", "Quran", BookOpen, "/#quran"],
  ["hafazan", "Hafazan", Brain, "/hafazan"],
  ["tadarus", "Tadarus", Users, "/#tadarus"],
  ["prayer", "Prayer", Clock, "/#prayer"],
] as const;

export function PrimaryHeader({
  active,
  onSelect,
}: {
  active: string;
  onSelect?: (id: string) => void;
}) {
  const [pending, setPending] = useState(0);
  useEffect(() => {
    const update = (e: Event) => setPending((e as CustomEvent).detail);
    window.addEventListener("family-pending", update);
    return () => window.removeEventListener("family-pending", update);
  }, []);
  return (
    <header>
      <div className="wrap row">
        <Link href="/#quran" className="wordmark" aria-label="myMuslim home">
          <span>
            <MoonStar size={23} />
          </span>
          myMuslim
        </Link>
        <nav aria-label="Primary">
          {sections.map(([id, title, Icon, href]) => {
            const content = (
              <>
                {id === "tadarus" && pending > 0 ? (
                  <span
                    className="family-pending"
                    aria-label={pending + " pending handoffs"}
                  >
                    {pending}
                  </span>
                ) : (
                  <Icon size={19} aria-hidden="true" />
                )}
                {title}
              </>
            );
            const current = active === id ? "location" : undefined;
            const isAnchor = href.startsWith("/#");
            return onSelect && isAnchor ? (
              <a
                key={id}
                href={"#" + id}
                aria-current={current}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    event.button !== 0
                  )
                    return;
                  event.preventDefault();
                  if (location.hash !== "#" + id)
                    window.history.pushState(null, "", "#" + id);
                  onSelect(id);
                  document
                    .getElementById(id)
                    ?.scrollIntoView({ behavior: "instant" });
                }}
              >
                {content}
              </a>
            ) : (
              <Link key={id} href={href} aria-current={current}>
                {content}
              </Link>
            );
          })}
        </nav>
        <div className="row">
          <AlertButton />
          <Account />
        </div>
      </div>
    </header>
  );
}
