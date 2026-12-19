---
"nextjs-plus": minor
---

Define typed cache tags with `defineCacheTags` and `tag` from `nextjs-plus/cache`.
Use `cacheTags` for cached reads, `updateTags` after a Server Action saves a change,
and `revalidateTags` for a refresh with a cache profile. Wrap a private query with
`gated` to check access before each read.

Tag builders throw `RangeError` above 256 encoded characters. `cacheTags` rejects
more than 128 distinct tags per call before registering any of them.
