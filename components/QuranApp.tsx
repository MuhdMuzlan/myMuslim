"use client";
import {
  BookOpen,
  GraduationCap,
  Mic,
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
import "@/app/(home)/home.css";
import "./navigation.css";
const modes = [
  ["/read", "Read", BookOpen],
  ["/audio", "Audio", Headphones],
  ["/studio", "Studio", Mic],
  ["/hafazan", "Hafazan", Brain],
  ["/learn", "Learn", GraduationCap],
] as const;
function QuranTabs({ path }: { path: string }) {
  const params = useSearchParams();
  const juz = Number(params.get("juz"));
  const family = Number.isInteger(juz) && juz >= 1 && juz <= 30;
  return (
    <div className="mode-wrap">
      <nav aria-label="myQuran tools">
        {modes.map(([href, title, Icon]) => (
          <Link
            key={href}
            href={
              href === path
                ? path + (params.size ? "?" + params.toString() : "")
                : href + (family && href !== "/hafazan" ? "?juz=" + juz : "")
            }
            aria-current={path === href ? "page" : undefined}
          >
            <Icon size={17} aria-hidden="true" />
            {title}
          </Link>
        ))}
      </nav>
      {family && (
        <Link
          className="circle-back"
          href={"/?familyJuz=" + juz + "#community"}
        >
          <Users size={16} />
          Family circle · Juz {juz}
        </Link>
      )}
    </div>
  );
}
function InnerHeader({ prayer, family }: { prayer: boolean; family: boolean }) {
  return (
    <div className="muslim inner-header">
      <PrimaryHeader
        active={family ? "community" : prayer ? "ibadah" : "quran"}
      />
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
  if (path === "/mushaf") return main;
  if (path === "/") return <AlertCenter>{main}</AlertCenter>;
  const prayer = path === "/prayer-times";
  const family = path === "/family-hafazan";
  return (
    <AlertCenter>
      <div className="inner-shell">
        <InnerHeader prayer={prayer} family={family} />
        {offline && (
          <div className="offline-banner" role="status">
            <WifiOff size={17} /> Offline · Some content needs a connection
          </div>
        )}
        {!prayer && !family && (
          <Suspense>
            <QuranTabs path={path} />
          </Suspense>
        )}
        {main}
      </div>
    </AlertCenter>
  );
}
