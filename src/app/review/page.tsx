import { ClientReview } from "@/features/workspace/review";
export const metadata = {
  title: "Private review · BriefReady",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default function Page() {
  return <ClientReview />;
}
