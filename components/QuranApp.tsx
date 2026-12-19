"use client";
import {
  BookMarked,
  BookOpen,
  WifiOff,
  Users,
  Headphones,
  Brain,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PrimaryHeader } from "./PrimaryHeader";
import { AlertCenter } from "@/features/notifications/Notifications";
import { AdzanHost } from "@/features/adzan/AdzanHost";
import { LockHost } from "@/features/phone-lock/LockHost";
import "@/app/(home)/home.css";
import "./navigation.css";

const modes = [
  ["/read", "Read", BookOpen],
  ["/mushaf", "Mushaf", BookMarked],
  ["/audio", "Audio", Headphones],
  ["/hafazan", "Hafazan", Brain],
] as const;

function QuranTabs({ path }: { path: string }) {
  const params = useSearchParams();
  const juz = Number(params.get("juz"));
  const family = Number.isInteger(juz) && juz >= 1 && juz <= 30;
  return (
    <div className="mode-wrap">
      <nav aria-label="Al-Quran tools">
        {modes.map(([href, title, Icon]) => (
          <Link
            key={href}
            href={
              href === path
                ? path + (params.size ? "?" + params.toString() : "")
                : href +
                  (family && href !== "/hafazan" && href !== "/mushaf"
                    ? "?juz=" + juz
                    : "")
            }
            aria-current={path === href ? "page" : undefined}
          >
            <Icon size={17} aria-hidden="true" />
            {title}
          </Link>
        ))}
      </nav>
      {family && (
        <Link className="circle-back" href={"/tadarus?familyJuz=" + juz}>
          <Users size={16} />
          Tadarus group · Juz {juz}
        </Link>
      )}
    </div>
  );
}

function InnerHeader({ active }: { active: string }) {
  return (
    <div className="muslim inner-header">
      <PrimaryHeader active={active} />
    </div>
  );
}

export function QuranApp({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [offline, setOffline] = useState(false);
  const previous = useRef(path);
  const back = useRef(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    const pop = () => {
      back.current = true;
    };
    const click = () => {
      back.current = false;
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    window.addEventListener("popstate", pop);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("popstate", pop);
      document.removeEventListener("click", click, true);
    };
  }, []);
  useLayoutEffect(() => {
    if (previous.current !== path && !back.current && !location.hash)
      window.scrollTo({ top: 0, behavior: "instant" });
    previous.current = path;
    back.current = false;
  }, [path]);

  const main = (
    <main id="main-content" tabIndex={-1}>
      {children}
    </main>
  );

  if (path === "/mushaf" || path === "/") {
    return (
      <AlertCenter>
        <AdzanHost>
          <LockHost>{main}</LockHost>
        </AdzanHost>
      </AlertCenter>
    );
  }

  const prayer = path === "/prayer-times";
  const tadarus = path === "/tadarus";
  const lock = path === "/lock";
  const active = prayer
    ? "prayer"
    : tadarus
      ? "tadarus"
      : lock
        ? ""
        : path === "/hafazan"
          ? "hafazan"
          : "quran";

  return (
    <AlertCenter>
      <AdzanHost>
        <LockHost>
          <div className="inner-shell">
            <InnerHeader active={active} />
            {offline && (
              <div className="offline-banner" role="status">
                <WifiOff size={17} /> Offline · Some content needs a connection
              </div>
            )}
            {!prayer && !tadarus && !lock && (
              <Suspense>
                <QuranTabs path={path} />
              </Suspense>
            )}
            {main}
          </div>
        </LockHost>
      </AdzanHost>
    </AlertCenter>
  );
}
