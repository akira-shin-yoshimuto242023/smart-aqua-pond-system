import "./globals.css";

export const metadata = {
  title: "Smart Aqua Pond | Monitoring",
  description: "Smart Aqua Pond monitoring and fish-health guidance system",
  icons: { icon: "/images/smart-aqua-logo.jpg" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#103b3b",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
