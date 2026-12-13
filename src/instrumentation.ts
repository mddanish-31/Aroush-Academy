export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { runCmsStartupSync } = await import("@/lib/cms/sync/startupSync");
    await runCmsStartupSync();
  }
}
