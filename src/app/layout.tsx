import { connection } from "next/server";
import type { Metadata } from "next";
import { fontVariables } from "./fonts";
import "./globals.css";
import { UnsavedChangesProvider } from "@/components/layout/unsaved-changes";

export const metadata: Metadata = {
  title: { default: "Renier Express | Customer website", template: "%s | Renier Express" },
  description: "Book and manage your Renier Express deliveries.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <UnsavedChangesProvider>{children}</UnsavedChangesProvider>
      </body>
    </html>
  );
}
