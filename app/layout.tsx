import type { Metadata } from "next";
import "./theme.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "CBEA Budget Transparency Portal",
    template: "%s | CBEA Budget Transparency Portal",
  },
  description: "Public record of the CSU-Aparri College of Business, Economics, and Accountancy Student Council funds collected and spent.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-background text-on-background font-body-sm min-h-screen selection:bg-primary selection:text-on-primary">
        <a
          href="#main-content"
          className="skip-link sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-on-background focus:text-background focus:px-md focus:py-sm focus:font-body-sm-strong focus:text-body-sm-strong focus:font-semibold focus:outline-2 focus:outline-offset-2 focus:outline-primary"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
