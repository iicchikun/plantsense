import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageFrame } from "@/components/organisms/page-frame";
import { publicEnv } from "@/lib/public-env";

export const metadata: Metadata = {
  title: "Privacy · PlantSense",
  description: "What happens to your plant photos, and who sees them",
};

const link = "font-medium text-foreground underline underline-offset-4";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t pt-5 text-muted-foreground">
      <h2 className="font-serif text-xl font-medium text-foreground">{title}</h2>
      {children}
    </section>
  );
}

// Every statement must stay true: update it with any change to who gets the photos or what is kept
export default function PrivacyPage() {
  const email = publicEnv.NEXT_PUBLIC_PRIVACY_EMAIL;
  return (
    <PageFrame>
      <article className="flex max-w-prose flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-serif text-3xl leading-tight font-medium">Privacy</h1>
          <p className="text-muted-foreground">
            PlantSense has no accounts, no ads and no tracking. It needs your plant photos to answer
            you, and it doesn&apos;t keep them.
          </p>
          <p className="text-sm text-muted-foreground">Last updated 29 December 2026</p>
        </div>

        <Section title="Your photos">
          <p>
            Your browser makes each photo smaller before sending it, which also removes hidden
            details such as where it was taken. We use it once, to check your plant.
          </p>
          <p>
            Checks aren&apos;t available in the EU, Iceland, Liechtenstein, Norway, Switzerland or
            the UK, because Google&apos;s free service may not be offered there. The example works
            everywhere.
          </p>
          <p>
            Your result stays in your browser and is gone when you close or reload the page. Please
            leave people, addresses and other personal things out of the picture.
          </p>
        </Section>

        <Section title="Who receives them">
          <ul className="flex flex-col gap-3">
            <li>
              <span className="font-medium text-foreground">Google (Gemini API)</span> looks at your
              photos and writes the answer. We use Google&apos;s free service, so Google may use the
              photos and answers to improve its products and train its AI, and people working for
              Google may look at them. We send no name or other details about you with them. See{" "}
              <a className={link} href="https://ai.google.dev/gemini-api/terms">
                Google&apos;s terms
              </a>
              .
            </li>
            <li>
              <span className="font-medium text-foreground">Pl@ntNet</span> suggests the species and
              possible diseases, using the Pl@ntNet recognition API. It says it doesn&apos;t store
              the photos, only a record that a request was made. See{" "}
              <a className={link} href="https://my.plantnet.org/terms_of_use">
                Pl@ntNet&apos;s terms
              </a>
              .
            </li>
            <li>
              <span className="font-medium text-foreground">Vercel</span> hosts PlantSense and
              passes your photos on. Our servers there are in Singapore, and Google may handle data
              in other countries.
            </li>
          </ul>
        </Section>

        <Section title="What else we use">
          <p>
            Your IP address, for a short time, so that nobody can use up everyone&apos;s checks, and
            the country it belongs to. We also count how many checks are made each day, without
            knowing who made them.
          </p>
          <p>
            If you choose light or dark mode, your browser remembers it. We don&apos;t set any
            cookies.
          </p>
        </Section>

        <Section title="Age">
          <p>PlantSense is for people aged 18 and over.</p>
        </Section>

        <Section title="Your rights and questions">
          <p>
            You send photos by choice, and you can stop at any time. You can ask what we hold about
            you, ask us to delete it, or complain to your data protection authority. We store
            nothing that identifies you, so there is usually nothing to look up.
          </p>
          {email && (
            <p>
              Write to{" "}
              <a className={link} href={`mailto:${email}`}>
                {email}
              </a>
              .
            </p>
          )}
        </Section>

        <Link href="/" className={link}>
          Back to PlantSense
        </Link>
      </article>
    </PageFrame>
  );
}
