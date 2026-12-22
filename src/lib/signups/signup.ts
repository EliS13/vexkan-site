/**
 * What a family sends when a student is coming to a workshop or wants to join
 * a program, and the rules for accepting it. Used by the form for quick
 * feedback and by the server, whose answer is the one that counts.
 *
 * This is children's information, so it stays at the minimum needed to reply:
 * no birthdates, home addresses or medical details.
 */

export const SIGNUP_KINDS = ["workshop", "program"] as const;
export type SignupKind = (typeof SIGNUP_KINDS)[number];

export const SIGNUP_STATUSES = ["new", "contacted", "enrolled", "withdrawn"] as const;
export type SignupStatus = (typeof SIGNUP_STATUSES)[number];

export const GRADES = [
  "Kindergarten",
  ...Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`),
];

export type SignupInput = {
  kind: SignupKind;
  slug: string;
  studentFirst: string;
  studentLast: string;
  studentGrade: string;
  guardianName: string;
  guardianEmail: string;
  guardianPhone: string;
  notes: string;
};

export type Signup = SignupInput & {
  id: string;
  createdAt: string;
  status: SignupStatus;
  /** When the club was emailed about it. Null means nobody has been told yet. */
  emailedAt: string | null;
};

export type SignupField = Exclude<keyof SignupInput, "kind" | "slug">;
export type FieldErrors = Partial<Record<SignupField, string>>;

const FIELDS: SignupField[] = [
  "studentFirst",
  "studentLast",
  "studentGrade",
  "guardianName",
  "guardianEmail",
  "guardianPhone",
  "notes",
];

const FIELD_MAX = 200;
export const NOTES_MAX = 1000;

export function isSignupKind(value: unknown): value is SignupKind {
  return SIGNUP_KINDS.includes(value as SignupKind);
}

export function isSignupStatus(value: unknown): value is SignupStatus {
  return SIGNUP_STATUSES.includes(value as SignupStatus);
}

/** Reads an untrusted body into a trimmed sign-up, or null if it is not one. */
export function parseSignup(body: unknown): SignupInput | null {
  if (typeof body !== "object" || body === null) return null;
  const raw = body as Record<string, unknown>;
  if (!isSignupKind(raw.kind) || typeof raw.slug !== "string") return null;

  const input = { kind: raw.kind, slug: raw.slug } as SignupInput;
  for (const field of FIELDS) {
    const value = raw[field] ?? "";
    if (typeof value !== "string") return null;
    input[field] = value.trim();
  }
  return input;
}

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/;

/**
 * Deliberately permissive. A parent fills this in on a phone, and arguing about
 * a plausible phone number costs the club a family.
 */
export function validateSignup(input: SignupInput): FieldErrors {
  const errors: FieldErrors = {};

  if (!input.studentFirst.trim()) errors.studentFirst = "Enter the student's first name.";
  if (!input.studentLast.trim()) errors.studentLast = "Enter the student's last name.";
  if (!GRADES.includes(input.studentGrade)) errors.studentGrade = "Choose the student's grade.";
  if (!input.guardianName.trim()) errors.guardianName = "Enter a parent or guardian's name.";

  const email = input.guardianEmail.trim();
  if (!email) errors.guardianEmail = "Enter an email address so we can reply.";
  else if (!EMAIL.test(email)) errors.guardianEmail = "That doesn't look like an email address.";

  const digits = input.guardianPhone.replace(/\D/g, "");
  if (!digits) errors.guardianPhone = "Enter a phone number.";
  else if (digits.length < 10) {
    errors.guardianPhone = "Enter a full phone number, including the area code.";
  }

  for (const field of FIELDS) {
    const max = field === "notes" ? NOTES_MAX : FIELD_MAX;
    if (input[field].length > max) errors[field] = `Please keep this under ${max} characters.`;
  }
  return errors;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}
