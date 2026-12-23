import type { Metadata } from "next";
import { Section } from "@/components/club/Section";
import { PhotoAdmin } from "./PhotoAdmin";

export const metadata: Metadata = {
  title: "Photos",
  robots: { index: false, follow: false },
};

export default function PhotoAdminPage() {
  return (
    <Section title="Photos" titleAs="h1">
      <PhotoAdmin />
    </Section>
  );
}
