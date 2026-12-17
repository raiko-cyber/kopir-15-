// Запускается один раз при старте сервера: если сервер проснулся в новый день — сбросить демо.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureDailyDemoReset } = await import("./lib/demoReset");
    await ensureDailyDemoReset();
  }
}
