import { Suspense } from "react";
import { e2eRoutes } from "../../routes";

async function Detail(props: PageProps<"/pages/[page]">) {
  const params = await e2eRoutes.page.parseParams(props);
  return (
    <>
      <h1>Page {params.page}</h1>
      <a href={e2eRoutes.page.href(params)}>Link to this page</a>
    </>
  );
}

export default function Page(props: PageProps<"/pages/[page]">) {
  return (
    <Suspense fallback={<p>Loading</p>}>
      <Detail {...props} />
    </Suspense>
  );
}
