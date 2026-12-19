import { Suspense } from "react";
import { Hafazan } from "@/features/hafazan/Hafazan";
export const metadata = { title: "Hafazan · myMuslim" };
export default function Page() {
  return (
    <Suspense fallback={<p>Opening Hafazan…</p>}>
      <Hafazan />
    </Suspense>
  );
}
