import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./globals.css";
import { Frame } from "@/components/shell/Frame";
export const metadata = {
  title: "BriefReady · Try before you build.",
  description: "Turn a client request into a reviewable project brief.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Frame>{children}</Frame>
      </body>
    </html>
  );
}

