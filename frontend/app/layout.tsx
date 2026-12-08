import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Nova AI — Your thinking partner",
  description: "A thoughtful AI assistant for ideas, work and learning."
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
