import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, deleteAccount, hasAdmin, signIn, type TestAccount } from "./helpers";

test.skip(!hasAdmin, "needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(
    r.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    })),
  ).toEqual([]);
}

test("sign-in failures are generic and signed-out users are sent to sign in", async ({ page }) => {
  await page.goto("/en/sign-in?mode=password");
  await page.getByLabel("Email address").first().fill("nobody@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("#main").getByRole("alert")).toHaveText("Incorrect email or password.");
  await axe(page);

  await page.goto("/en/account");
  await expect(page).toHaveURL(/\/en\/sign-in\?next=/);
  await page.goto("/en/profiles/manage");
  await expect(page).toHaveURL(/\/en\/sign-in/);
});

test("sign-up rejects short passwords and shows the same screen as sign-in pages are accessible", async ({
  page,
}) => {
  await page.goto("/en/sign-up");
  await page.getByLabel("Email address").fill("someone@example.com");
  const pw = page.getByLabel("Password", { exact: true });
  await pw.evaluate((el: HTMLInputElement) => el.removeAttribute("minlength"));
  await pw.fill("short");
  await page.getByRole("button", { name: "Validate" }).click();
  await expect(page.locator("#main").getByRole("alert")).toContainText("at least 10 characters");
  await axe(page);
  for (const path of ["/en/forgot-password", "/ar/sign-in", "/fr/sign-up"]) {
    await page.goto(path);
    await axe(page);
  }
});

test.describe.serial("profiles, Kids mode and account", () => {
  let acc: TestAccount;
  test.beforeAll(async () => {
    acc = await createAccount();
  });
  test.afterAll(async () => {
    if (acc) await deleteAccount(acc);
  });

  test("a new account creates an adult profile", async ({ page }) => {
    await signIn(page, acc);
    // No profiles yet: the picker sends the user straight to profile creation.
    await expect(page).toHaveURL(/\/en\/profiles\/new/);
    await page.getByLabel("Name").fill("Parent");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/\/en\/profiles\/manage\?saved=1/);
    await expect(page.getByText("Profile saved.")).toBeVisible();
    await axe(page);
  });

  test("a kids profile needs guardian consent and a valid, non-trivial PIN", async ({ page }) => {
    await signIn(page, acc);
    await page.goto("/en/profiles/new");
    await page.getByLabel("Name").fill("Little Lamp");
    await page.getByRole("checkbox", { name: /^Kids profile/ }).check();
    await page.getByLabel("Parental PIN (4 to 6 digits)").fill("2580");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page.locator("#main").getByRole("alert")).toContainText("parent or guardian");

    await page.getByLabel("Name").fill("Little Lamp");
    await page.getByRole("checkbox", { name: /^Kids profile/ }).check();
    await page.getByLabel(/I am the parent/).check();
    await page.getByLabel("Parental PIN (4 to 6 digits)").fill("1111");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page.locator("#main").getByRole("alert")).toContainText("too easy to guess");

    await page.getByLabel("Name").fill("Little Lamp");
    await page.getByRole("checkbox", { name: /^Kids profile/ }).check();
    await page.getByLabel(/I am the parent/).check();
    await page.getByLabel("Parental PIN (4 to 6 digits)").fill("2580");
    await page.getByRole("button", { name: "Create profile" }).click();
    await expect(page).toHaveURL(/profiles\/manage\?saved=1/);
    await expect(page.getByText("Little Lamp")).toBeVisible();
    await axe(page);
  });

  test("My List works for the adult profile", async ({ page }) => {
    await signIn(page, acc);
    await page.getByRole("button", { name: "Parent" }).click();
    await expect(page).toHaveURL(/\/en$/);
    await page.goto("/en/title/demo-harvest-of-grace");
    await page.getByRole("button", { name: "Add to My List" }).click();
    await expect(page.getByRole("button", { name: "Remove from My List" })).toBeVisible();
    await page.goto("/en/my-list");
    await expect(page.getByRole("link", { name: /Harvest of Grace/ }).first()).toBeVisible();
    await axe(page);
    await page.goto("/en/title/demo-harvest-of-grace");
    await page.getByRole("button", { name: "Remove from My List" }).click();
    await expect(page.getByRole("button", { name: "Add to My List" })).toBeVisible();
    await page.goto("/en/my-list");
    await expect(page.getByText("Nothing in your list yet")).toBeVisible();
  });

  test("account page: devices, export, deletion request and cancel", async ({ page }) => {
    await signIn(page, acc);
    await page.goto("/en/account");
    await expect(page.getByText(acc.email)).toBeVisible();
    await expect(page.getByText("(This device)")).toBeVisible();
    await axe(page);

    const res = await page.request.post("/api/me/export", {
      headers: { origin: `http://localhost:${process.env.E2E_PORT ?? 3100}` },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.email).toBe(acc.email);
    expect(body.viewerProfiles).toHaveLength(2);
    expect(JSON.stringify(body)).not.toMatch(/pin_hash|push_token/);
    const bad = await page.request.post("/api/me/export", {
      headers: { origin: "https://evil.example" },
    });
    expect(bad.status()).toBe(403);

    await page.locator("select[name=quietStart]").selectOption("22");
    await page.locator("select[name=quietEnd]").selectOption("7");
    await page.getByRole("checkbox", { name: "Push" }).first().check();
    await page.getByRole("button", { name: "Save preferences" }).click();
    await expect(page.getByText("Preferences saved.")).toBeVisible();
    await expect(page.locator("select[name=quietStart]")).toHaveValue("22");
    await expect(page.locator("select[name=quietEnd]")).toHaveValue("7");
    await expect(page.getByRole("checkbox", { name: "Push" }).first()).toBeChecked();

    await page.getByRole("button", { name: "Request account deletion" }).click();
    await expect(page.getByText(/Deletion requested/)).toBeVisible();
    await page.getByRole("button", { name: "Cancel deletion" }).click();
    await expect(page.getByText("Deletion cancelled.")).toBeVisible();
  });

  test("Kids mode restricts the catalogue, hides search, and needs the PIN to leave", async ({
    page,
  }) => {
    await signIn(page, acc);
    await page.getByRole("button", { name: /Little Lamp/ }).click();
    await expect(page).toHaveURL(/explore\?type=kids/);
    await expect(page.getByText("Shomerr Kids").first()).toBeVisible();
    await expect(page.getByRole("searchbox")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Pip/ }).first()).toBeVisible();
    await axe(page);

    // Search is not available to kids profiles.
    await page.goto("/en/search?q=harvest");
    await expect(page).toHaveURL(/explore\?type=kids/);
    // Adult titles are blocked by decideAccess on the detail page.
    await page.goto("/en/explore");
    await expect(page.getByRole("link", { name: /Harvest of Grace/ })).toHaveCount(0);
    await page.goto("/en/title/demo-harvest-of-grace");
    await expect(page.getByText("Not available on this profile")).toBeVisible();
    // Managing profiles is a parent action.
    await page.goto("/en/profiles/new");
    await expect(page).toHaveURL(/profiles\/unlock/);

    // Leaving needs the PIN.
    await page.goto("/en/profiles");
    await page.getByRole("button", { name: /Parent/ }).click();
    await expect(page).toHaveURL(/profiles\/unlock/);
    await page.getByLabel("Parental PIN").first().fill("9999");
    await page.getByRole("button", { name: "Unlock" }).click();
    await expect(page.locator("#main").getByRole("alert")).toContainText("4 attempts left");
    await page.getByLabel("Parental PIN").first().fill("2580");
    await page.getByRole("button", { name: "Unlock" }).click();
    await expect(page).toHaveURL(/\/en$/);
    // Depending on the width, search is a box or an icon link.
    const header = page.getByRole("banner");
    await expect(
      header.getByRole("searchbox").or(header.locator(`a[href$="/search"]:visible`)),
    ).toBeVisible();
  });

  test("five wrong PINs lock the PIN, even for the right one", async ({ page }) => {
    await signIn(page, acc);
    await page.getByRole("button", { name: /Little Lamp/ }).click();
    await expect(page).toHaveURL(/explore\?type=kids/);
    await page.goto("/en/profiles");
    await page.getByRole("button", { name: /Parent/ }).click();
    await expect(page).toHaveURL(/profiles\/unlock/);
    for (let i = 0; i < 5; i++) {
      await page.getByLabel("Parental PIN").first().fill("9999");
      await page.getByRole("button", { name: "Unlock" }).click();
      const expected = i < 4 ? `${4 - i} attempt` : "Too many wrong attempts";
      await expect(page.locator("#main").getByRole("alert")).toContainText(expected);
    }
    await expect(page.locator("#main").getByRole("alert")).toContainText("Too many wrong attempts");
    await page.getByLabel("Parental PIN").first().fill("2580");
    await page.getByRole("button", { name: "Unlock" }).click();
    await expect(page.locator("#main").getByRole("alert")).toContainText("Too many wrong attempts");
    await expect(page).toHaveURL(/profiles\/unlock/);
  });
});
