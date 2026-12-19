import { Suspense } from "react";
import { Mushaf } from "@/features/mushaf/Mushaf";

export const metadata = { title: "Mushaf · myMuslim" };

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Opening Mushaf…</p>}>
      <Mushaf />
    </Suspense>
  );
}
