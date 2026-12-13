const [, , command, ...rest] = process.argv;

async function main(): Promise<void> {
  if (command === "reminders") {
    const dateFlag = rest.find((arg) => arg.startsWith("--date="));
    const date = dateFlag?.slice("--date=".length) ?? new Date().toISOString().slice(0, 10);
    console.log(JSON.stringify({ ok: true, job: "reminders", date, status: "noop-phase-0" }));
    return;
  }

  console.error("Usage: pnpm jobs:run reminders --date=YYYY-MM-DD");
  process.exitCode = 1;
}

void main();
