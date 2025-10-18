import { Suspense } from 'react';
import { ReadView } from '@/components/app/read-view';
import { Header } from '@/components/layout/header';

export default function ReadPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-1 flex flex-col items-center justify-start p-4 md:p-8">
        <Suspense fallback={<p>Loading reading session...</p>}>
          <ReadView />
        </Suspense>
      </main>
    </div>
  );
}
