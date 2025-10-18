import { BookOpenText } from 'lucide-react';
import Link from 'next/link';

export function Header() {
  return (
    <header className="w-full border-b bg-card">
      <div className="container mx-auto flex items-center h-16 px-4">
        <Link href="/" className="flex items-center gap-2 text-foreground">
          <BookOpenText className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold font-headline">ReadPal</h1>
        </Link>
      </div>
    </header>
  );
}
