import './globals.css';

export const metadata = {
  title: 'YouTube Keyword AI — Extract Video Keywords Instantly',
  description: 'Paste any YouTube video or channel link to instantly extract all keywords, tags, and search terms people use to find similar content.',
  keywords: ['YouTube keywords', 'video tags extractor', 'YouTube SEO', 'keyword generator'],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
