import { test, expect } from "@playwright/test";
import {
  confirmedGuests,
  startingRosterKey,
} from "../src/client/starting-roster";

test("an original saved guest list picks up Nick for the next gathering", async ({
  page,
  context,
}) => {
  await context.addInitScript(
    ({ key, names }) => {
      if (localStorage.getItem(key) === null)
        localStorage.setItem(key, JSON.stringify(names));
    },
    { key: startingRosterKey, names: confirmedGuests.slice(0, -1) },
  );
  await page.goto("/dev");
  await page
    .getByRole("button", { name: "Manage starting roster", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: /Starting roster/ }),
  ).toHaveValue(confirmedGuests.join("\n"));
  await page
    .getByRole("button", { name: "Close people settings", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Start a gathering", exact: true })
    .click();
  await expect(page.locator(".player-row")).toHaveCount(8);
  await expect(
    page.locator(".player-name strong").filter({ hasText: /^Nick$/ }),
  ).toHaveCount(1);
});

test("the confirmed starting roster can be edited and remembered for new gatherings", async ({
  page,
}) => {
  await page.goto("/dev");
  await page
    .getByRole("button", { name: "Manage starting roster", exact: true })
    .click();
  const roster = page.getByRole("textbox", { name: /Starting roster/ });
  await expect(roster).toHaveValue(confirmedGuests.join("\n"));
  await roster.fill("Avery\nBlair\nClover");
  await page
    .getByRole("button", { name: "Save my people", exact: true })
    .click();
  await page.reload();
  await page
    .getByRole("button", { name: "Manage starting roster", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: /Starting roster/ }),
  ).toHaveValue("Avery\nBlair\nClover");
  await page
    .getByRole("button", { name: "Close people settings", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Start a gathering", exact: true })
    .click();
  await expect(page.locator(".player-row")).toHaveCount(3);
  expect(await page.locator(".player-name strong").allTextContents()).toEqual(
    expect.arrayContaining(["Avery", "Blair", "Clover"]),
  );
});

test("a guided Mafia demo simulates private actions without changing the saved people", async ({
  page,
  context,
}) => {
  await context.addInitScript(
    ({ key }) =>
      localStorage.setItem(key, JSON.stringify(["Real gathering guest"])),
    { key: startingRosterKey },
  );
  const response = await page.request.post("/api/rooms", {
    data: { demo: true, story: false },
  });
  expect(response.status()).toBe(201);
  const created = (await response.json()) as { code: string; token: string };
  await context.addInitScript(
    ({ code, token }) => localStorage.setItem(`playroom:host:${code}`, token),
    created,
  );
  await page.goto(`/dev/host/${created.code}`);
  const next = page.getByRole("button", {
    name: "Next demo scene",
    exact: true,
  });
  await expect(next).toBeVisible();
  await expect(page.locator(".mafia-game")).toHaveAttribute(
    "data-phase",
    "briefing",
  );
  await next.click();
  await expect(page.locator(".mafia-game")).toHaveAttribute(
    "data-stage",
    "night_mafia",
  );
  await next.click();
  await expect(page.locator(".mafia-game")).toHaveAttribute(
    "data-stage",
    "night_doctor",
  );
  await next.click();
  await expect(page.locator(".mafia-game")).toHaveAttribute(
    "data-stage",
    "night_detective",
  );
  await expect(page.locator(".error-box")).toHaveCount(0);
  await page.getByRole("button", { name: "Reset demo", exact: true }).click();
  await expect(page.locator(".mafia-game")).toHaveAttribute(
    "data-phase",
    "briefing",
  );
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!),
      startingRosterKey,
    ),
  ).toEqual(["Real gathering guest"]);
});
