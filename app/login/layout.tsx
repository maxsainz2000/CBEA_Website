import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Officer Sign In',
};

export default function LoginLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
