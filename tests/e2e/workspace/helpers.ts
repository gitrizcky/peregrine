import { expect, type Page } from "@playwright/test";

export const VIEWS = ["My Tasks", "Tasks", "Board", "Sprints", "Projects", "Settings"] as const;
export type ViewName = (typeof VIEWS)[number];

/** Opens a workspace view through the sidebar, the same way a person would. */
export async function openView(page: Page, view: ViewName) {
  if (!/\/acme\//.test(page.url())) {
    await page.goto("/acme/my-issues");
  }
  const navigation = page.getByRole("navigation", { name: "Views" });
  await navigation.getByRole("link", { name: view, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(`^${view}`) })).toBeVisible();
}

export function uniqueName(prefix: string) {
  return `${prefix} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Creates a task through the global “New task” dialog and waits for it to appear in the list. */
export async function createTask(page: Page, title: string, options: { priority?: string } = {}) {
  await page.getByRole("button", { name: "Create task" }).click();
  const dialog = page.getByRole("dialog", { name: "Create task" });
  await dialog.getByLabel("Title").fill(title);
  if (options.priority) {
    await dialog.getByRole("button", { name: /^Priority:/ }).click();
    await page.getByRole("menuitem", { name: options.priority }).click();
  }
  await dialog.getByRole("button", { name: /^Create .*task$/ }).click();
  await expect(dialog).toBeHidden();

  // Creating a task opens its details (existing behavior); close them to get back to the list.
  const details = page.getByRole("dialog", { name: title });
  await expect(details).toBeVisible();
  await details.getByRole("button", { name: "Close task details" }).click();
  await expect(details).toBeHidden();
  // Let the optimistic row settle on its saved id before the caller interacts with it.
  await page.waitForLoadState("networkidle");
}

export function taskRow(page: Page, title: string) {
  return page.getByRole("button", { name: title, exact: true });
}

/** Neither the page nor any inner scroll area may scroll sideways, except areas meant to (the board). */
export async function expectNoHorizontalOverflow(page: Page) {
  const offenders = await page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) found.push("document");
    for (const node of document.querySelectorAll<HTMLElement>(".workspace-scroll:not([data-horizontal-scroll])")) {
      if (node.scrollWidth > node.clientWidth + 1) found.push(node.className.slice(0, 60));
    }
    return found;
  });
  expect(offenders).toEqual([]);
}

/** The whole row for a task title, for reaching its checkbox and action menu. */
export function rowFor(page: Page, title: string) {
  return page.locator("div.group").filter({ has: taskRow(page, title) });
}
