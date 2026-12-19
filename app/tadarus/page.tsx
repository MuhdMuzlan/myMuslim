"use client";

import { Circle } from "@/features/family-circle/Circle";
import { Tadarus } from "@/features/tadarus/Tadarus";
import { useAccount } from "@/features/account/Session";
import "../(home)/home.css";

export default function TadarusPage() {
  const { profile } = useAccount();
  return (
    <div className="muslim page">
      <div className="tadarus-head">
        <h1>Tadarus</h1>
        <p>
          Create or join a private 30-juz Tadarus group, schedule Surah Night,
          or track your personal khatam.
        </p>
      </div>
      <div className="tadarus-stack">
        <Circle today={null} key={profile?.id ?? "guest"} />
        <Tadarus />
      </div>
    </div>
  );
}
