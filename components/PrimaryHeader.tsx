"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Brain, Clock, Lock, MoonStar, Users } from "lucide-react";
import { Account } from "@/features/account/Account";
import { AlertButton } from "@/features/notifications/Notifications";

const sections = [
  ["quran", "Quran", BookOpen, "/read"],
  ["hafazan", "Hafazan", Brain, "/hafazan"],
  ["tadarus", "Tadarus", Users, "/tadarus"],
  ["prayer", "Prayer", Clock, "/prayer-times"],
] as const;

export function PrimaryHeader({
  active,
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
        <Link href="/" className="wordmark" aria-label="myMuslim home">
          <span>
            <MoonStar size={23} />
          </span>
          myMuslim
        </Link>
        <nav aria-label="Primary">
          {sections.map(([id, title, Icon, href]) => {
            const current = active === id ? "page" : undefined;
            return (
              <Link key={id} href={href} aria-current={current}>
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
              </Link>
            );
          })}
        </nav>
        <div className="row">
          <Link
            href="/lock"
            className="bell"
            aria-label="Phone Lock"
            title="Recitation Phone Lock"
          >
            <Lock size={19} aria-hidden="true" />
          </Link>
          <AlertButton />
          <Account />
        </div>
      </div>
    </header>
  );
}
