import { Hono } from "hono";
import { z } from "zod";
import {
  QUIZ_QUESTIONS,
  consumeRateLimit,
  parseUnsubscribeToken,
  scoreQuiz,
} from "@aidsentry/core";
import type { ApiEnv } from "../app.js";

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

function clientIp(c: { req: { header: (name: string) => string | undefined } }): string {
  const forwarded = c.req.header("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return c.req.header("x-real-ip") ?? "unknown";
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

    await consumeRateLimit(deps.db, deps.clock, clientIp(c), {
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

  app.get("/api/public/unsubscribe", async (c) => {
    const deps = c.get("deps");
    const token = c.req.query("token");
    if (!token) {
      return c.json({ error: { code: "VALIDATION", message: "Missing token" } }, 400);
    }
    const email = parseUnsubscribeToken(token, deps.signingSecret);
    if (!email) {
      return c.json({ error: { code: "VALIDATION", message: "Invalid unsubscribe link" } }, 400);
    }
    await deps.leadService.unsubscribe(email);
    return c.json({ ok: true, message: "You have been unsubscribed." });
  });

  return app;
}
