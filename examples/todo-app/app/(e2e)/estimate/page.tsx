import { Suspense } from "react";
import { EstimateForm } from "./form";
import { getUserLocale } from "./locale";

async function Estimate() {
  return <EstimateForm locale={await getUserLocale()} />;
}

export default function Page() {
  return (
    <main>
      <Suspense fallback={<p>Loading form…</p>}>
        <Estimate />
      </Suspense>
    </main>
  );
}
