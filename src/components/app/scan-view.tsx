'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Camera, RefreshCcw, Zap } from 'lucide-react';
import { placeholderImages } from '@/lib/placeholder-images';

const sampleText = "The quick brown fox jumps over the lazy dog. This is a sample text to practice your reading. You can replace it with any text you want to read. The app will listen to your voice and highlight the words as you read them correctly. If you make a mistake, the word will be highlighted in a different color, and you will get audio feedback to help you improve.";

export function ScanView() {
  const [text, setText] = useState(sampleText);
  const router = useRouter();

  const handleStartReading = () => {
    if (text.trim()) {
      router.push(`/read?text=${encodeURIComponent(text)}`);
    }
  };

  return (
    <Card className="w-full max-w-2xl shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Camera className="w-6 h-6" />
          Scan Text
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative w-full aspect-[4/3] bg-muted rounded-lg overflow-hidden border">
          <Image
            src={placeholderImages.cameraView.imageUrl}
            alt={placeholderImages.cameraView.description}
            fill
            className="object-cover"
            data-ai-hint={placeholderImages.cameraView.imageHint}
          />
          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
            <p className="text-white text-lg font-semibold">Camera view is simulated</p>
          </div>
          <div className="absolute top-4 right-4 flex flex-col gap-4">
            <Button variant="ghost" size="icon" className="text-white bg-black/30 hover:bg-white/20">
              <RefreshCcw className="w-5 h-5" />
              <span className="sr-only">Switch Camera</span>
            </Button>
            <Button variant="ghost" size="icon" className="text-white bg-black/30 hover:bg-white/20">
              <Zap className="w-5 h-5" />
              <span className="sr-only">Toggle Flash</span>
            </Button>
          </div>
        </div>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder="Scanned text will appear here. You can also paste your own text."
          className="resize-none text-base"
        />
      </CardContent>
      <CardFooter>
        <Button onClick={handleStartReading} disabled={!text.trim()} className="w-full" size="lg">
          Start Reading
        </Button>
      </CardFooter>
    </Card>
  );
}
