import type { Metadata } from 'next';
import './style.css';

export const metadata: Metadata = {
  title: 'Failure Monitor | ConfluenceBridge',
  description: 'Turn recurring application failures into actionable Jira investigations.',
};
export default function Layout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en"><body>{children}</body></html>;
}
