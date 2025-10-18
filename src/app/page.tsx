import { Header } from '@/components/layout/header';
import { ScanView } from '@/components/app/scan-view';

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-1 flex flex-col items-center justify-center p-4 md:p-8">
        <ScanView />
      </main>
    </div>
  );
}
