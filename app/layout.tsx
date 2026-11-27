import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Speko | Voice refraction",
  description: "Speak the eye test, get a checked prescription.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
