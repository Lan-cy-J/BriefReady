import { Frame } from "@/components/shell/Frame";

// Only editor routes hydrate browser drafts and listen for cross-tab changes.
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Frame>{children}</Frame>;
}
