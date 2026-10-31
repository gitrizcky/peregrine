import { expect, test } from "@playwright/test";
import { openView, uniqueName } from "./helpers";

test.describe("workflow templates", () => {
  test("Enterprise Change Request team seeds checklist, warns on missing deliverables, and skips conditional documents", async ({ page }) => {
    await openView(page, "Settings");
    const teamName = uniqueName("Delivery");
    const identifier = `C${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    await page.locator("#new-team-name").fill(teamName);
    await page.locator("#new-team-identifier").fill(identifier);
    await page.locator("#new-team-template").selectOption({ label: "Enterprise Change Request" });
    await page.getByRole("button", { name: "Create team" }).click();

    const team = page.getByRole("region", { name: `${teamName} team` });
    await expect(team.getByRole("heading", { name: "Deliverables", exact: true })).toBeVisible();
    await expect(team.getByRole("textbox", { name: "Field name", exact: true }).first()).toHaveValue("CR Type");
    await page.waitForLoadState("networkidle");

    await page.getByRole("navigation").getByRole("link", { name: new RegExp(teamName) }).click();
    await openView(page, "Board");
    for (const status of ["Backlog", "Design (LLD)", "Development", "Customer Testing", "Release"]) {
      await expect(page.getByRole("heading", { name: status, exact: true })).toBeVisible();
    }

    const title = uniqueName("CR partition");
    await page.getByRole("button", { name: "Add task to Backlog" }).click();
    await page.getByLabel("New task in Backlog").fill(title);
    await page.getByLabel("New task in Backlog").press("Enter");
    const card = page.getByRole("region", { name: "Backlog" }).getByRole("button", { name: new RegExp(title) });
    await expect(card).toContainText("Docs 0/6");
    await page.waitForLoadState("networkidle");
    await card.click();

    const details = page.getByRole("dialog", { name: title });
    await expect(details.getByRole("heading", { name: /Checklist/ })).toContainText("0/14");
    await expect(details.getByRole("checkbox", { name: "LLD completed" })).toBeVisible();

    await details.getByRole("combobox", { name: "Status" }).selectOption({ label: "Development" });
    const warning = page.getByRole("dialog", { name: `Move ${identifier}-1 to Development?` });
    const missing = warning.getByRole("list", { name: "Missing requirements" });
    await expect(missing).toContainText("CR Type is empty");
    await expect(missing).toContainText("IFA must be ready");
    await expect(missing).toContainText("LLD must be ready");
    await warning.getByRole("button", { name: "Cancel" }).click();
    await expect(details.getByRole("combobox", { name: "Status" }).locator("option:checked")).toHaveText("Backlog");

    await details.getByRole("combobox", { name: "Status" }).selectOption({ label: "Development" });
    await page.getByRole("dialog", { name: /to Development\?$/ }).getByRole("button", { name: "Move anyway" }).click();
    await expect(details.getByRole("combobox", { name: "Status" }).locator("option:checked")).toHaveText("Development");

    await details.getByRole("combobox", { name: "CR Type" }).selectOption("Standard");
    await expect(details.getByRole("region", { name: "Deliverables" })).toContainText("Not required (CR Type: Standard)");
    await expect(details.getByRole("combobox", { name: "BA Security Testing state" })).toBeDisabled();

    await details.getByRole("combobox", { name: "IFA state" }).selectOption("ready");
    await expect(details.getByRole("heading", { name: "Deliverables" })).toContainText("1/6 ready");

    // Checking "Request CRQ number" drafts the WhatsApp message for the customer admin. On a phone the
    // dialog is taller than the screen: it must scroll, and its close button must stay reachable.
    const desktop = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 640 });
    await details.getByRole("checkbox", { name: "Request CRQ number" }).click();
    const crq = page.getByRole("dialog", { name: "Request CRQ number" });
    const preview = crq.getByLabel("Message preview");
    await expect(preview).toContainText(`Judul release : ${title}`);
    await expect(preview).toContainText("Downtime : No Downtime");
    await expect(preview).toContainText("BR Number : BR0000000149406");
    await crq.getByLabel("BR Number").fill("BR0000000150000");
    await expect(preview).toContainText("BR Number : BR0000000150000");
    const whatsapp = crq.getByRole("link", { name: "Open WhatsApp" });
    await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=Judul%20release/);
    const box = (await crq.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(640);
    await whatsapp.scrollIntoViewIfNeeded();
    await expect(whatsapp).toBeInViewport();
    await crq.getByRole("button", { name: "Close" }).click();
    await expect(crq).toBeHidden();
    await page.setViewportSize(desktop);

    // Checked items keep the template order, including after a reload.
    await details.getByRole("checkbox", { name: "LLD completed" }).click();
    await page.waitForLoadState("networkidle");
    const expectedOrder = ["Assess CR and confirm IFA dependencies (in and out)", "LLD completed", "UT document produced"];
    const order = () => details.getByRole("checkbox").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label")));
    expect((await order()).slice(0, 3)).toEqual(expectedOrder);
    await page.reload();
    await page.getByRole("region", { name: "Development" }).getByRole("button", { name: new RegExp(title) }).click();
    await expect(details.getByRole("heading", { name: /Checklist/ })).toContainText("2/14");
    const reloaded = await order();
    expect(reloaded.slice(0, 3)).toEqual(expectedOrder);
    expect(reloaded.indexOf("Request CRQ number")).toBe(5);
  });
});
