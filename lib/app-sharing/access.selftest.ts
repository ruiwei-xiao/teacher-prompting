/**
 * Sharing roles: owner / invited editor / invited viewer / link access.
 * Runs against the JSON file stores in a temp directory.
 * Run: npx tsx lib/app-sharing/access.selftest.ts
 */
import assert from "node:assert/strict";
import fs from "fs/promises";
import os from "os";
import path from "path";

async function main() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "app-sharing-"));
  process.chdir(dir);
  delete process.env.POSTGRES_URL;
  delete process.env.POSTGRES_URL_NON_POOLING;
  delete process.env.POSTGRES_PRISMA_URL;
  process.env.APP_SHARING_DATA_FILE = path.join(
    dir,
    ".data",
    "app-sharing.json",
  );

  const { createApp, updateApp } = await import("@/lib/app-store/store");
  const access = await import("./access");
  const store = await import("./store");
  const { listSharedWithMe } = await import("./shared-with-me");

  const now = new Date().toISOString();
  await createApp({
    id: "bot-1",
    ownerId: "owner-1",
    name: "Debugging Coach",
    provider: "openai",
    model: "gpt-4o-mini",
    apiKey: "",
    systemPrompt: "Be a tutor.",
    createdAt: now,
    updatedAt: now,
  });

  const owner = { id: "owner-1", email: "owner@example.test" };
  const ed = { id: "u-ed", email: "Editor@Example.test" };
  const viewer = { id: "u-view", email: "viewer@example.test" };
  const stranger = { id: "u-x", email: "x@example.test" };

  const { getAppById } = await import("@/lib/app-store/store");
  let app = (await getAppById("bot-1"))!;

  assert.equal(await access.resolveAppAccess(app, owner), "owner");
  assert.equal(await access.resolveAppAccess(app, stranger), null);
  assert.equal(await access.resolveAppAccess(app, null), null);
  assert.equal(await access.getGeneralAccess(app), "restricted");

  await store.upsertInvite("bot-1", ed.email, "editor");
  await store.upsertInvite("bot-1", viewer.email, "viewer");
  assert.equal(
    await access.resolveAppAccess(app, ed),
    "editor",
    "email match ignores case",
  );
  assert.equal(await access.resolveAppAccess(app, viewer), "viewer");
  assert.ok(await access.getAppForEditor("bot-1", ed));
  assert.equal(await access.getAppForEditor("bot-1", viewer), null);
  assert.equal(await access.getAppForEditor("bot-1", stranger), null);
  assert.equal((await access.getAppForEditor("bot-1", owner))?.role, "owner");
  assert.equal(await access.hasOtherEditors(app), true);

  // Changing a role and removing someone.
  await store.upsertInvite("bot-1", viewer.email, "editor");
  assert.equal(await access.resolveAppAccess(app, viewer), "editor");
  await store.removeCollaborator("bot-1", viewer.email);
  assert.equal(await access.resolveAppAccess(app, viewer), null);

  // Link access: view for everyone, edit only when signed in.
  app = (await updateApp("bot-1", {
    projectShareSlug: "debugging-coach-project",
    projectShareVisibility: "public",
  }))!;
  assert.equal(await access.getGeneralAccess(app), "viewer");
  assert.equal(await access.resolveAppAccess(app, stranger), "viewer");
  assert.equal(await access.resolveAppAccess(app, null), "viewer");
  await store.setLinkRole("bot-1", "editor");
  assert.equal(await access.getGeneralAccess(app), "editor");
  assert.equal(await access.resolveAppAccess(app, stranger), "editor");
  assert.equal(await access.resolveAppAccess(app, null), "viewer");

  // A link visit lists the bot under Shared with me, without granting access.
  await store.recordProjectOpened("bot-1", stranger.email);
  let shared = await listSharedWithMe(stranger);
  assert.equal(shared.length, 1);
  assert.equal(shared[0].role, "editor");
  assert.equal(shared[0].href, "/app/bot-1/editor");

  // Turning the link off removes the link visitor's access and listing...
  app = (await updateApp("bot-1", { projectShareVisibility: "private" }))!;
  assert.equal(await access.getGeneralAccess(app), "restricted");
  assert.equal(await access.resolveAppAccess(app, stranger), null);
  assert.equal((await listSharedWithMe(stranger)).length, 0);
  // ...but invited people keep theirs, and a visit never downgrades an invite.
  await store.recordProjectOpened("bot-1", ed.email);
  assert.equal(await access.resolveAppAccess(app, ed), "editor");
  shared = await listSharedWithMe(ed);
  assert.equal(shared.length, 1);
  assert.equal(shared[0].name, "Debugging Coach");

  // Owner never sees their own bot in Shared with me.
  await store.recordProjectOpened("bot-1", owner.email);
  assert.equal((await listSharedWithMe(owner)).length, 0);

  await store.deleteSharingForApp("bot-1");
  assert.equal((await store.listCollaborators("bot-1")).length, 0);
  assert.equal(await access.resolveAppAccess(app, ed), null);

  await fs.rm(dir, { recursive: true, force: true });
  console.log("app-sharing access selftest ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
