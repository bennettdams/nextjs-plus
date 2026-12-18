import { expect, test } from "@playwright/test";

test.use({ javaScriptEnabled: false });

for (const selected of [false, true]) {
  test(`native multipart form with ${selected ? "checked box and empty file" : "no selection"}`, async ({
    page,
  }) => {
    await page.goto("/form-data");
    await page.getByLabel("Due").fill("2026-03-01");
    await page.getByLabel("Reminder").fill("2026-03-01T10:00+01:00");
    await page.getByLabel("Hours").fill("2,7");
    await page.getByLabel("Priority").fill("1.234");
    if (selected) {
      await page.getByLabel("Done").check();
      await page.getByLabel("Labels").selectOption(["home", "work"]);
      await page.getByLabel("Attachment").setInputFiles({
        name: "empty.txt",
        mimeType: "text/plain",
        buffer: Buffer.alloc(0),
      });
    }
    const response = page.waitForResponse("**/api/form-data");
    await page.getByRole("button", { name: "Submit" }).click();
    expect(await (await response).json()).toEqual({
      done: selected,
      labels: selected ? ["work", "home"] : [],
      due: "2026-03-01",
      reminder: "2026-03-01T09:00:00.000Z",
      hours: 2.7,
      priority: 1.234,
      attachment: selected ? { name: "empty.txt", size: 0 } : null,
    });
  });
}

test("the server rejects repeated scalars and malformed localized numbers", async ({ request }) => {
  const data = new FormData();
  data.append("done", "false");
  data.append("done", "on");
  data.append("hours", "1.23");
  data.append("priority", "1e2");
  data.append("due", "2026-03-01");
  data.append("reminder", "2026-03-01T10:00");
  const response = await request.post("/api/form-data", { multipart: data });
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual([["done"], ["reminder"], ["hours"], ["priority"]]);
});
