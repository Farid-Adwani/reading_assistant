'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Camera, ScanText, Loader, AlertCircle, Upload, FileImage } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import Image from 'next/image';
import { recognizeText } from '@/app/actions/recognize-text';


export function ScanView() {
  const [text, setText] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState('camera');
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);

  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    }
  };

  const startCamera = async () => {
    try {
      if (streamRef.current) {
        stopCamera();
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });
      streamRef.current = stream;
      setHasCameraPermission(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (error) {
      console.error('Error accessing camera:', error);
      setHasCameraPermission(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'camera') {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [activeTab]);

  const processImage = async (imageSource: string) => {
    setIsScanning(true);
    setText('');
    toast({
        title: "Scanning Text...",
        description: "This may take a moment depending on the image.",
    });

    try {
        const result = await recognizeText(imageSource);
        if (result.error) {
          throw new Error(result.error);
        }
        setText(result.text || '');
        toast({
            title: "Text Recognized",
            description: "The text from the image has been extracted.",
        });
    } catch (error: any) {
        console.error("OCR Error:", error);
        toast({
            variant: 'destructive',
            title: "Scan Failed",
            description: error.message || "Could not recognize text from the image. Please try again with a clearer image.",
        });
    } finally {
        setIsScanning(false);
    }
  };

  const handleScanFromCamera = async () => {
    if (!videoRef.current) return;
    
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const context = canvas.getContext('2d');
    if (context) {
      context.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      processImage(dataUrl);
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        setUploadedImage(result);
        setText(''); // Clear previous text when a new image is uploaded
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleScanUploadedImage = () => {
    if (uploadedImage) {
      processImage(uploadedImage);
    }
  }

  return (
    <Card className="w-full max-w-2xl shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ScanText className="w-6 h-6" />
          Extract Text for Reading
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="camera"><Camera className="mr-2"/> From Camera</TabsTrigger>
            <TabsTrigger value="upload"><Upload className="mr-2"/> From File</TabsTrigger>
          </TabsList>
          <TabsContent value="camera">
            <div className="relative w-full aspect-[4/3] bg-muted rounded-lg overflow-hidden border mt-4">
              <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
              {isScanning && (
                <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center bg-black/50">
                  <Loader className="w-12 h-12 animate-spin text-white" />
                  <p className="text-white mt-4 text-lg font-semibold">Scanning...</p>
                </div>
              )}
              {hasCameraPermission === false && (
                <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center p-4 bg-background">
                   <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Camera Access Required</AlertTitle>
                    <AlertDescription>
                      Please allow camera access in your browser settings to use this feature. You may need to refresh the page after granting permission.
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
             <Button onClick={handleScanFromCamera} disabled={isScanning || !hasCameraPermission} className="w-full mt-4">
              {isScanning ? (
                <>
                  <Loader className="mr-2 h-5 w-5 animate-spin" /> Scanning...
                </>
              ) : (
                <>
                  <ScanText className="mr-2 h-5 w-5" /> Scan Text from Camera
                </>
              )}
            </Button>
          </TabsContent>
          <TabsContent value="upload">
            <div className="relative w-full aspect-[4/3] bg-muted rounded-lg overflow-hidden border mt-4 flex items-center justify-center">
                {uploadedImage ? (
                    <Image src={uploadedImage} alt="Uploaded for OCR" layout="fill" objectFit="contain" />
                ) : (
                    <div className="text-center text-muted-foreground">
                        <FileImage className="mx-auto h-12 w-12" />
                        <p>Image preview will appear here</p>
                    </div>
                )}
                {isScanning && (
                    <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center bg-black/50">
                      <Loader className="w-12 h-12 animate-spin text-white" />
                      <p className="text-white mt-4 text-lg font-semibold">Scanning...</p>
                    </div>
                )}
            </div>
            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <Button onClick={handleUploadClick} disabled={isScanning} variant="outline">
                    <Upload className="mr-2 h-5 w-5" /> Choose Image
                </Button>
                <Button onClick={handleScanUploadedImage} disabled={isScanning || !uploadedImage}>
                    {isScanning ? (
                        <>
                         <Loader className="mr-2 h-5 w-5 animate-spin" /> Scanning...
                        </>
                    ) : (
                        <>
                        <ScanText className="mr-2 h-5 w-5" /> Scan Uploaded Image
                        </>
                    )}
                </Button>
            </div>
          </TabsContent>
        </Tabs>

        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder="Scanned text will appear here. You can also paste your own text."
          className="resize-none text-base"
        />
      </CardContent>
      <CardFooter>
        <Link href={`/read?text=${encodeURIComponent(text)}`} className="w-full"
          aria-disabled={!text.trim()}
          tabIndex={!text.trim() ? -1 : undefined}
          onClick={(e) => {
            if (!text.trim()) {
              e.preventDefault();
            }
          }}
        >
          <Button disabled={!text.trim()} className="w-full" size="lg">
            <span className="w-full">Start Reading</span>
          </Button>
        </Link>
      </CardFooter>
    </Card>
  );
}
