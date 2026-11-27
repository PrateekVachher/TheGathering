import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import sharp from "sharp";
import type { CameraAlbumPage, CameraPhoto } from "../src/shared/camera";

const base = process.env.PLAYROOM_URL ?? "http://127.0.0.1:3001";
async function managementKey() {
  if (process.env.PLAYROOM_CAMERA_MANAGEMENT_KEY)
    return process.env.PLAYROOM_CAMERA_MANAGEMENT_KEY;
  if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname))
    return undefined;
  try {
    return (
      JSON.parse(await readFile(".data\\camera-management.json", "utf8")) as {
        key: string;
      }
    ).key;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return undefined;
    throw error;
  }
}
test("the shared camera keeps the party open, shares photos across guests, and downloads unchanged originals and ZIPs", async ({
  page,
  browser,
}, info) => {
  const key = await managementKey();
  const id = randomUUID();
  const filename = `camera-check-${id}.png`;
  const original = await sharp({
    create: { width: 4096, height: 3072, channels: 3, background: "#8da689" },
  })
    .png()
    .toBuffer();
  const expectedHash = createHash("sha256").update(original).digest("hex");
  let uploaded: CameraPhoto | undefined;
  const guestContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    await page.goto("/");
    await expect(
      page.getByRole("link", {
        name: "Open party camera (new tab)",
        exact: true,
      }),
    ).toHaveAttribute("href", "/camera");
    await expect(page.locator(".shared-party")).toBeVisible();
    const popup = page.waitForEvent("popup");
    await page
      .getByRole("link", { name: "Open party camera (new tab)", exact: true })
      .click();
    const camera = await popup;
    await expect(camera).toHaveURL(`${base}/camera`);
    await expect(
      camera.getByRole("heading", { name: /Keep the night/ }),
    ).toBeVisible();
    await expect(
      camera.getByLabel("Take a full-resolution photo", { exact: true }),
    ).toHaveAttribute("capture", "environment");
    await expect(
      camera.getByLabel("Add original photos", { exact: true }),
    ).toHaveAttribute("multiple", "");
    const guest = await guestContext.newPage();
    await guest.goto(`${base}/camera`);
    await expect(
      guest.getByRole("heading", { name: /Keep the night/ }),
    ).toBeVisible();
    await camera
      .getByRole("textbox", { name: /Your name/ })
      .fill("Camera check");
    const uploadedResponse = camera.waitForResponse(
      (response) =>
        response.url().endsWith("/api/camera/photos") &&
        response.request().method() === "POST" &&
        response.status() === 201,
    );
    const chooser = camera.waitForEvent("filechooser");
    await camera
      .getByRole("button", { name: "Take a photo", exact: true })
      .click();
    await (
      await chooser
    ).setFiles({ name: filename, mimeType: "image/png", buffer: original });
    uploaded = (await (await uploadedResponse).json()) as CameraPhoto;
    expect(uploaded.sha256).toBe(expectedHash);
    expect(uploaded.bytes).toBe(original.length);
    await expect(camera.locator(".camera-upload-saved")).toContainText(
      filename,
    );
    await expect(
      camera.getByRole("button", { name: "Take a photo", exact: true }),
    ).toBeEnabled();
    const card = camera.locator(".camera-photo").filter({
      has: camera.getByRole("button", {
        name: `View photo ${filename}`,
        exact: true,
      }),
    });
    const otherCard = guest.locator(".camera-photo").filter({
      has: guest.getByRole("button", {
        name: `View photo ${filename}`,
        exact: true,
      }),
    });
    await expect(card).toBeVisible();
    await expect(otherCard).toBeVisible({ timeout: 20000 });
    await expect(card.locator("img")).toBeVisible();
    expect(
      await camera.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await camera.locator(".camera-hero").screenshot({
      path: `test-results/camera-hero-${info.project.name}.png`,
    });
    await card.screenshot({
      path: `test-results/camera-photo-${info.project.name}.png`,
    });
    const downloadEvent = camera.waitForEvent("download");
    await card
      .getByRole("link", { name: `Download original ${filename}`, exact: true })
      .click();
    const download = await downloadEvent;
    const path = await download.path();
    if (!path)
      throw new Error("The original photo download did not produce a file.");
    const actual = await readFile(path);
    expect(createHash("sha256").update(actual).digest("hex")).toBe(
      expectedHash,
    );
    const dimensions = await sharp(actual).metadata();
    expect([dimensions.width, dimensions.height]).toEqual([4096, 3072]);
    const response = await page.request.get(
      `/api/camera/photos/${uploaded.id}/original`,
    );
    expect(response.headers()["x-original-sha256"]).toBe(expectedHash);
    const album = (await (
      await page.request.get("/api/camera")
    ).json()) as CameraAlbumPage;
    if (album.totalBytes <= 50 * 1024 * 1024) {
      const zipEvent = camera.waitForEvent("download");
      await camera
        .getByRole("link", { name: "Download album ZIP", exact: true })
        .click();
      const zip = await zipEvent;
      const zipPath = await zip.path();
      if (!zipPath) throw new Error("The album ZIP did not download.");
      const archive = await readFile(zipPath);
      expect(archive.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 3, 4]));
      expect(archive.includes(original)).toBe(true);
    } else
      info.annotations.push({
        type: "note",
        description:
          "Live album is over 50 MB; original integrity is checked without downloading everyone else's whole archive.",
      });
    await card
      .getByRole("button", { name: `View photo ${filename}`, exact: true })
      .click();
    await expect(
      camera.getByRole("dialog", { name: "Photo viewer", exact: true }),
    ).toBeVisible();
    await camera
      .getByRole("button", { name: "Close photo", exact: true })
      .click();
    await expect(
      camera.getByRole("dialog", { name: "Photo viewer", exact: true }),
    ).toHaveCount(0);
    await camera
      .getByRole("button", { name: "Share camera", exact: true })
      .click();
    await expect(
      camera.getByRole("img", {
        name: "Scan to open the shared party camera",
        exact: true,
      }),
    ).toBeVisible();
    await expect(camera.locator(".camera-share code")).toHaveText(
      `${base}/camera`,
    );
    expect(
      (await page.request.delete(`/api/camera/photos/${uploaded.id}`)).status(),
    ).toBe(403);
    if (key) {
      await camera.goto(`${base}/camera#manage=${encodeURIComponent(key)}`);
      await expect(
        camera.locator(".camera-management > summary"),
      ).toContainText("unlocked");
      await expect(camera).toHaveURL(`${base}/camera`);
      await camera.locator(".camera-management > summary").click();
      camera.once("dialog", (dialog) => {
        void dialog.accept();
      });
      await card
        .getByRole("button", { name: `Delete ${filename}`, exact: true })
        .click();
      await expect(card).toHaveCount(0);
      expect(
        (
          await page.request.get(`/api/camera/photos/${uploaded.id}/original`)
        ).status(),
      ).toBe(404);
      uploaded = undefined;
    } else
      info.annotations.push({
        type: "note",
        description:
          "Set PLAYROOM_CAMERA_MANAGEMENT_KEY to exercise owner controls against a hosted album.",
      });
    await camera.close();
    await expect(page.locator(".shared-party")).toBeVisible();
  } finally {
    if (key && uploaded) {
      const deleted = await page.request.delete(
        `/api/camera/photos/${uploaded.id}`,
        { headers: { Authorization: `Bearer ${key}` } },
      );
      expect([204, 404]).toContain(deleted.status());
    }
    await guestContext.close();
  }
});
