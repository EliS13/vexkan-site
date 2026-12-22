import { org } from "@/content/club/org";
import type { Signup } from "./signup";

/**
 * Tells the club about a sign-up, through Resend. The recipient is fixed to the
 * club's own inbox: a public form that emails whatever address is typed into it
 * is a way to send spam in the club's name.
 *
 * Plain fetch, like the VEX and Supabase calls: this needs one request.
 */

const API = "https://api.resend.com";

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.SIGNUPS_FROM_EMAIL);
}

export function signupEmail(signup: Signup, title: string) {
  const student = `${signup.studentFirst} ${signup.studentLast}`;
  const lead =
    signup.kind === "workshop"
      ? `${student} is coming to ${title}.`
      : `${student} would like to join ${title}.`;
  return {
    subject: `${signup.kind === "workshop" ? "Workshop" : "Program"} sign-up: ${student}, ${title}`.replace(/\s+/g, " "),
    text: [
      lead,
      "",
      `Student: ${student}`,
      `Grade: ${signup.studentGrade}`,
      `Parent or guardian: ${signup.guardianName}`,
      `Email: ${signup.guardianEmail}`,
      `Phone: ${signup.guardianPhone}`,
      `Notes: ${signup.notes || "none"}`,
      "",
      "Reply to this email to write to the parent.",
      ...(signup.kind === "workshop"
        ? ["The attached Excel file lists everyone signed up so far."]
        : []),
    ].join("\n"),
  };
}

export async function sendSignupEmail(
  signup: Signup,
  title: string,
  attachment?: { filename: string; content: Uint8Array },
): Promise<void> {
  if (!isEmailConfigured()) throw new Error("Email is not configured.");

  // Overridable so the whole path can be tried against a stand-in.
  const res = await fetch(`${process.env.RESEND_API_BASE || API}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": signup.id,
    },
    body: JSON.stringify({
      from: process.env.SIGNUPS_FROM_EMAIL,
      to: [org.email],
      reply_to: signup.guardianEmail,
      ...signupEmail(signup, title),
      ...(attachment && {
        attachments: [
          {
            filename: attachment.filename,
            content: Buffer.from(attachment.content).toString("base64"),
          },
        ],
      }),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
