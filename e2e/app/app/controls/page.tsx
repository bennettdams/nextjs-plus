import { Suspense } from "react";
import { Controls } from "./controls";

async function Results({ searchParams }: PageProps<"/controls">) {
  const { q, tag, wide } = await searchParams;
  return <p>Server: {JSON.stringify({ q, tag, wide })}</p>;
}

export default function Page(props: PageProps<"/controls">) {
  return (
    <Suspense fallback={null}>
      <Controls />
      <Results {...props} />
    </Suspense>
  );
}
