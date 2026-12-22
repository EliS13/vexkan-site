import { isEmailConfigured, sendSignupEmail } from "./email";
import { signupsWorkbook } from "./sheet";
import type { Signup } from "./signup";
import { isStoreConfigured, listSignups, markEmailed } from "./store";
import { targetTitle } from "./target";

/**
 * Whether the forms can be offered. Both halves are needed: a sign-up saved
 * where nobody is told about it is worse than no form at all.
 */
export function signupsAreConfigured(): boolean {
  return isStoreConfigured() && isEmailConfigured();
}

/**
 * Emails the club about a sign-up that is already saved. Never throws: the
 * family is signed up either way, and a failure stays visible on the admin page
 * as "Not emailed".
 */
export async function deliverSignup(signup: Signup): Promise<void> {
  try {
    const attachment =
      signup.kind === "workshop"
        ? signupsWorkbook(signup.kind, signup.slug, await listSignups(signup))
        : undefined;
    await sendSignupEmail(signup, targetTitle(signup.kind, signup.slug), attachment);
    await markEmailed(signup.id);
  } catch (error) {
    console.error(`signup ${signup.id} not emailed:`, error);
  }
}
