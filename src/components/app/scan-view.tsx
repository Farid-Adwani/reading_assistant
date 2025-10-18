'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Camera, ScanText, Loader, AlertCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import Tesseract from 'tesseract.js';

export function ScanView() {
  const [text, setText] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [scanProgress, setScanProgress] = useState(0);
  
  const router = useRouter();
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const getCameraPermission = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { 
          facingMode: "environment",
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        } });
        streamRef.current = stream;
        setHasCameraPermission(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (error) {
        console.error('Error accessing camera:', error);
        setHasCameraPermission(false);
        toast({
          variant: 'destructive',
          title: 'Camera Access Denied',
          description: 'Please enable camera permissions in your browser settings to use this feature.',
        });
      }
    };

    getCameraPermission();

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [toast]);
  

  const handleStartReading = () => {
    if (text.trim()) {
      router.push(`/read?text=${encodeURIComponent(text)}`);
    }
  };

  const handleScanText = async () => {
    if (!videoRef.current) return;
    setIsScanning(true);
    setScanProgress(0);
    
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const context = canvas.getContext('2d');
    if (context) {
      context.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUri = canvas.toDataURL('image/jpeg');
      
      try {
        const { data: { text: recognizedText } } = await Tesseract.recognize(
          dataUri,
          'eng',
          {
            logger: m => {
              if (m.status === 'recognizing text') {
                setScanProgress(Math.round(m.progress * 100));
              }
            }
          }
        );
        setText(recognizedText);
        toast({
          title: "Text Recognized",
          description: "The text from the camera has been extracted.",
        })
      } catch (error) {
        console.error("Text recognition error", error);
        toast({
          variant: 'destructive',
          title: "Scan Failed",
          description: "Could not recognize text from the image. Please try again.",
        })
      }
    }
    setIsScanning(false);
    setScanProgress(0);
  }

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
          <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
          {isScanning && (
            <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center bg-black/50">
              <Loader className="w-12 h-12 animate-spin text-white" />
              <p className="text-white mt-4 text-lg font-semibold">Scanning...</p>
              <p className="text-white/80">{scanProgress > 0 ? `${scanProgress}%` : ''}</p>
            </div>
          )}
          {hasCameraPermission === false && (
            <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center p-4 bg-background">
               <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Camera Access Required</AlertTitle>
                <AlertDescription>
                  Please allow camera access in your browser settings to use this feature.
                </AlertDescription>
              </Alert>
            </div>
          )}
           {hasCameraPermission === null && (
            <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-background">
              <Loader className="w-8 h-8 animate-spin" />
              <p className="ml-2">Requesting camera access...</p>
            </div>
           )}
        </div>

        <Button onClick={handleScanText} disabled={isScanning || !hasCameraPermission} className="w-full">
          {isScanning ? (
            <>
              <Loader className="mr-2 h-5 w-5 animate-spin" /> Scanning...
            </>
          ) : (
            <>
              <ScanText className="mr-2 h-5 w-5" /> Scan Text
            </>
          )}
        </Button>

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
