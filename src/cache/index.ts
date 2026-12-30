import "server-only";
import { cacheTag, revalidateTag, updateTag } from "next/cache.js";
import type { CacheTag } from "./tags.js";

export { defineCacheTags, tag } from "./tags.js";

type ConditionalTag = CacheTag | false | null | undefined | "" | 0;

function unique(tags: ConditionalTag[]) {
  const batch = new Set<CacheTag>();
  for (const tag of tags) {
    if (!tag) continue;
    if (process.env.NODE_ENV === "development" && batch.has(tag)) {
      console.warn("Duplicate cache tag in the same call. Each tag is used once.");
    }
    batch.add(tag);
  }
  return batch;
}

export function cacheTags(...tags: ConditionalTag[]): void {
  const batch = unique(tags);
  if (!batch.size) return;
  if (batch.size > 128) {
    throw new RangeError("cacheTags accepts at most 128 distinct tags per call");
  }
  cacheTag(...batch);
}

export function updateTags(...tags: ConditionalTag[]): void {
  for (const tag of unique(tags)) updateTag(tag);
}

type Profile = string | { expire: number };

export function revalidateTags({ profile }: { profile: Profile }, ...tags: ConditionalTag[]): void {
  if (
    typeof profile === "string"
      ? !profile.trim()
      : !Number.isFinite(profile?.expire) || profile.expire < 0
  ) {
    throw new TypeError("Expected a cache profile name or a nonnegative expiration");
  }
  for (const tag of unique(tags)) revalidateTag(tag, profile);
}

/** The guard must throw to deny access. Keep the returned function outside "use cache". */
export function guarded<Args extends unknown[], Result>(
  guard: NoInfer<(...args: Args) => void | Promise<void>>,
  query: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return async (...args) => {
    if ((await guard(...args)) !== undefined) {
      throw new TypeError("A query guard must throw on denial and return nothing on success");
    }
    return query(...args);
  };
}
