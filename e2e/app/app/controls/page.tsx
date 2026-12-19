import { Suspense } from "react";
import { routes } from "../routes";
import { Controls } from "./controls";

async function Results(props: PageProps<"/controls">) {
  const values = await routes.controls.parseSearchParams(props, { onInvalid: "fallback" });
  return <p>Server: {JSON.stringify(values)}</p>;
}

export default function Page(props: PageProps<"/controls">) {
  return (
    <Suspense fallback={null}>
      <Controls />
      <Results {...props} />
    </Suspense>
  );
}
