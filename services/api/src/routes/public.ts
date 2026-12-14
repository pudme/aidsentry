import { Hono } from "hono";
import { z } from "zod";
import {
  QUIZ_QUESTIONS,
  consumeRateLimit,
  parseUnsubscribeToken,
  scoreQuiz,
} from "@aidsentry/core";
import type { ApiEnv } from "../app.js";
import { resolveClientIp } from "../client-ip.js";

const AnswerSchema = z.object({
  questionId: z.string().min(1),
  value: z.enum(["yes", "no", "not_sure"]),
});

const QuizSubmitSchema = z
  .object({
    answers: z.array(AnswerSchema).length(QUIZ_QUESTIONS.length),
    email: z.string().email().max(320).optional(),
    school: z.string().min(1).max(200).optional(),
    consent: z.boolean().optional(),
    /** Honeypot — must stay empty. */
    companyWebsite: z.string().max(200).optional(),
    /** Client form open time (ms since epoch). */
    formOpenedAt: z.number().int().positive(),
  })
  .strict();

const MIN_FORM_MS = 2_000;

const TOKEN_PATTERN = /^[A-Za-z0-9_\-.]{10,1024}$/;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function unsubscribeHtml(title: string, body: string): string {
  return [
    "<!doctype html>",
    '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>${escapeHtml(title)} · AidSentry</title></head>`,
    '<body style="font-family: system-ui, sans-serif; max-width: 32rem; margin: 4rem auto; padding: 0 1rem; line-height: 1.5">',
    `<h1>${escapeHtml(title)}</h1>`,
    body,
    "</body></html>",
  ].join("");
}

async function readUnsubscribeToken(c: {
  req: {
    query: (name: string) => string | undefined;
    header: (name: string) => string | undefined;
    json: () => Promise<unknown>;
    parseBody: () => Promise<Record<string, unknown>>;
  };
}): Promise<string | undefined> {
  const fromQuery = c.req.query("token");
  if (fromQuery) return fromQuery;
  const contentType = c.req.header("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await c.req.json().catch(() => ({}))) as { token?: unknown };
    return typeof body.token === "string" ? body.token : undefined;
  }
  if (
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data")
  ) {
    const body = await c.req.parseBody();
    return typeof body.token === "string" ? body.token : undefined;
  }
  return undefined;
}

export function publicRoutes(): Hono<ApiEnv> {
  const app = new Hono<ApiEnv>();

  app.get("/api/public/quiz/questions", (c) => {
    return c.json({ questions: QUIZ_QUESTIONS });
  });

  app.post("/api/public/quiz", async (c) => {
    const deps = c.get("deps");
    const body = QuizSubmitSchema.parse(await c.req.json());

    // Honeypot: bots fill hidden fields; accept silently.
    if (body.companyWebsite && body.companyWebsite.trim().length > 0) {
      return c.json({ ok: true, ignored: true });
    }

    const openedAt = body.formOpenedAt;
    const now = Date.parse(deps.clock.isoNow());
    if (!Number.isFinite(openedAt) || now - openedAt < MIN_FORM_MS) {
      return c.json({ ok: true, ignored: true });
    }

    const ip = resolveClientIp({
      mode: deps.mode,
      header: (name) => c.req.header(name),
      env: c.env,
    });
    await consumeRateLimit(deps.db, deps.clock, ip, {
      keyPrefix: "quiz",
      limit: 10,
      windowSeconds: 60,
    });

    if (body.email && body.school && body.consent === true) {
      const result = await deps.leadService.createLeadAndSendReport({
        email: body.email,
        school: body.school,
        consent: true,
        answers: body.answers,
      });

      return c.json({
        ok: true,
        leadId: result.lead.leadId,
        score: result.score.score,
        overallBand: result.score.overallBand,
        requirements: result.score.requirements,
        topGaps: result.score.topGaps,
        emailed: true,
      });
    }

    const scored = scoreQuiz(body.answers);
    return c.json({
      ok: true,
      score: scored.score,
      overallBand: scored.overallBand,
      requirements: scored.requirements,
      topGaps: scored.topGaps,
    });
  });

  // GET never changes state: link scanners and prefetchers follow GET links in email.
  app.get("/api/public/unsubscribe", (c) => {
    const deps = c.get("deps");
    const token = c.req.query("token");
    if (!token || !TOKEN_PATTERN.test(token) || !parseUnsubscribeToken(token, deps.signingSecret)) {
      return c.html(
        unsubscribeHtml(
          "Invalid unsubscribe link",
          "<p>This link is invalid or has been altered. Use the link from your most recent AidSentry email.</p>",
        ),
        400,
      );
    }
    const action = `/api/public/unsubscribe?token=${encodeURIComponent(token)}`;
    return c.html(
      unsubscribeHtml(
        "Unsubscribe from AidSentry emails",
        [
          "<p>Confirm below and we will stop sending readiness report emails to this address.</p>",
          `<form method="post" action="${escapeHtml(action)}">`,
          '<button type="submit" style="font: inherit; padding: 0.6rem 1.2rem; cursor: pointer">Confirm unsubscribe</button>',
          "</form>",
        ].join(""),
      ),
    );
  });

  // Handles the confirm form, the web /unsubscribe page (JSON), and RFC 8058 one-click
  // (form body `List-Unsubscribe=One-Click`, token in the List-Unsubscribe URL query).
  app.post("/api/public/unsubscribe", async (c) => {
    const deps = c.get("deps");
    const token = await readUnsubscribeToken(c);
    const email =
      token && TOKEN_PATTERN.test(token)
        ? parseUnsubscribeToken(token, deps.signingSecret)
        : undefined;
    const wantsHtml = (c.req.header("accept") ?? "").includes("text/html");
    if (!email) {
      if (wantsHtml) {
        return c.html(
          unsubscribeHtml("Invalid unsubscribe link", "<p>This link is invalid.</p>"),
          400,
        );
      }
      return c.json({ error: { code: "VALIDATION", message: "Invalid unsubscribe link" } }, 400);
    }
    await deps.leadService.unsubscribe(email);
    if (wantsHtml) {
      return c.html(
        unsubscribeHtml("You are unsubscribed", "<p>We will not email this address again.</p>"),
      );
    }
    return c.json({ ok: true, message: "You have been unsubscribed." });
  });

  return app;
}
