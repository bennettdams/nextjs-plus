import { Controls, PreviewFrame, VersionedEditor } from "./controls";
import { Suspense } from "react";
import { getUserLocale } from "../estimate/locale";
import { BrowserForm } from "./form";

async function Probe() {
  return <BrowserForm locale={await getUserLocale()} />;
}

export default function Page() {
  return (
    <Suspense fallback="Loading…">
      <Probe />
      <Controls />
      <VersionedEditor />
      <PreviewFrame />
    </Suspense>
  );
}
