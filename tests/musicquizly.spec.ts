import { test, expect } from "@playwright/test";

test("MusicQuizly opens separately from the home and room menus", async ({
  page,
  context,
}, info) => {
  await context.route("https://www.musicquizly.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>MusicQuizly</h1>" }),
  );
  await page.goto("/dev");
  const music = page.getByRole("link", {
    name: "Play MusicQuizly (opens in a new tab)",
    exact: true,
  });
  await expect(music).toContainText("scores stay there");
  await expect(music).toHaveAttribute("rel", "noopener noreferrer");
  await music.screenshot({
    path: `test-results/musicquizly-${info.project.name}.png`,
  });
  const homePopup = page.waitForEvent("popup");
  await music.click();
  const external = await homePopup;
  await expect(external).toHaveURL("https://www.musicquizly.com/");
  await external.close();
  await page
    .getByRole("button", { name: "Start a gathering", exact: true })
    .click();
  await expect(page.locator(".player-row")).toHaveCount(8);
  const roomUrl = page.url();
  const roomPopup = page.waitForEvent("popup");
  await music.click();
  const fromRoom = await roomPopup;
  await expect(fromRoom).toHaveURL("https://www.musicquizly.com/");
  await expect(page).toHaveURL(roomUrl);
  await expect(page.locator(".player-row")).toHaveCount(8);
  await fromRoom.close();
});
