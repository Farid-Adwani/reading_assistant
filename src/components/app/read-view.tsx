'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { provideSpokenFeedback } from '@/ai/flows/provide-spoken-feedback-flow';
import { Word } from './word';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Mic, MicOff, BookCopy, Loader2 } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { FeedbackTool } from './feedback-tool';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';

interface IWindow extends Window {
  SpeechRecognition: any;
  webkitSpeechRecognition: any;
}

const getSpeechRecognition = () => {
  if (typeof window !== 'undefined') {
    return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  }
  return null;
}

export function ReadView() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const textToRead = useMemo(() => searchParams.get('text') || "You can start reading now. Press the 'Start Reading' button.", [searchParams]);
  
  const words = useMemo(() => textToRead.trim().split(/\s+/).filter(w => w.length > 0), [textToRead]);
  
  const [isListening, setIsListening] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [wordStates, setWordStates] = useState<('pending' | 'correct' | 'incorrect')[]>(() => Array(words.length).fill('pending'));
  const [fontSize, setFontSize] = useState(24);
  
  const recognitionRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const feedbackTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const playFeedback = useCallback(async (accuracy: number, mistake?: string) => {
    if (feedbackTimeoutRef.current) clearTimeout(feedbackTimeoutRef.current);
    feedbackTimeoutRef.current = setTimeout(async () => {
      try {
        const { media } = await provideSpokenFeedback({ accuracy, mistake });
        if (media) {
          if (!audioRef.current) {
            audioRef.current = new Audio();
          }
          audioRef.current.src = media;
          audioRef.current.play();
        }
      } catch (error) {
        console.error('Failed to get audio feedback:', error);
        toast({
          variant: "destructive",
          title: "Audio Feedback Error",
          description: "Could not generate audio feedback.",
        });
      }
    }, 500); // Debounce feedback
  }, [toast]);
  
  const processTranscript = useCallback((transcript: string) => {
    if (!transcript) return;
  
    const spokenWord = transcript.trim().toLowerCase().split(/\s+/).pop() || '';
    const targetWord = words[currentWordIndex]?.replace(/[^a-zA-Z0-9'-]/g, '').toLowerCase();
  
    if (spokenWord && targetWord && spokenWord === targetWord) {
      setWordStates(prev => {
        const newStates = [...prev];
        newStates[currentWordIndex] = 'correct';
        return newStates;
      });
      setCurrentWordIndex(prev => prev + 1);
      
      if ((currentWordIndex + 1) % 5 === 0 && currentWordIndex < words.length -1) {
        playFeedback(1); // Encouragement
      }
    } else if (spokenWord && targetWord) {
      setWordStates(prev => {
        const newStates = [...prev];
        newStates[currentWordIndex] = 'incorrect';
        return newStates;
      });
      playFeedback(0, `You said '${spokenWord}', but the word is '${words[currentWordIndex]}'. Try again.`);
      
      // Revert to pending for next attempt
      setTimeout(() => {
        setWordStates(prev => {
          const newStates = [...prev];
          if (newStates[currentWordIndex] === 'incorrect') {
            newStates[currentWordIndex] = 'pending';
          }
          return newStates;
        });
      }, 1500);
    }
  }, [currentWordIndex, words, playFeedback]);

  useEffect(() => {
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      toast({
        variant: "destructive",
        title: "Browser Not Supported",
        description: "Speech recognition is not supported in this browser. Please use Chrome or Edge.",
      });
      return;
    }
    
    recognitionRef.current = new SpeechRecognition();
    const recognition = recognitionRef.current;
    recognition.continuous = true;
    recognition.interimResults = false; // We only care about final results for word-by-word
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      const last = event.results.length - 1;
      const transcript = event.results[last][0].transcript;
      processTranscript(transcript);
    };

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech') {
        console.error('Speech recognition error:', event.error);
        toast({
          variant: "destructive",
          title: "Speech Recognition Error",
          description: `Error: ${event.error}. Please check your microphone.`,
        });
      }
      setIsListening(false);
    };

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (feedbackTimeoutRef.current) {
        clearTimeout(feedbackTimeoutRef.current);
      }
    };
  }, [processTranscript, toast]);
  
  useEffect(() => {
    if (isListening) {
      recognitionRef.current?.start();
    } else {
      recognitionRef.current?.stop();
    }
  }, [isListening]);

  useEffect(() => {
    if (currentWordIndex > 0 && currentWordIndex === words.length) {
      setIsListening(false);
      playFeedback(1, "Excellent! You have completed the text. Well done.");
    }
  }, [currentWordIndex, words.length, playFeedback]);

  const toggleListening = () => {
    if (currentWordIndex >= words.length && words.length > 0) { // Reset if finished
      setCurrentWordIndex(0);
      setWordStates(Array(words.length).fill('pending'));
      setIsListening(true);
    } else {
      setIsListening(prev => !prev);
    }
  };
  
  if (!words.length || words[0] === '') {
    return (
      <Card className="w-full max-w-4xl shadow-lg">
        <CardHeader>
          <CardTitle>Reading Practice</CardTitle>
        </CardHeader>
        <CardContent>
          <p>No text to read. Please go back and scan some text.</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="w-full max-w-4xl shadow-lg">
      <CardHeader>
        <CardTitle>Reading Practice</CardTitle>
        <CardDescription>Read the text below. The app will follow along.</CardDescription>
      </CardHeader>
      <CardContent>
        <div 
          className="p-6 border rounded-lg bg-white dark:bg-slate-900 transition-all" 
          style={{ fontSize: `${fontSize}px`, lineHeight: 1.8 }}
        >
          {words.map((word, index) => (
            <Word
              key={index}
              word={word}
              state={index === currentWordIndex && isListening ? 'current' : wordStates[index]}
            />
          ))}
        </div>

        <div className="mt-6 pt-6 border-t">
            <Label htmlFor="font-size-slider" className="mb-2 block text-sm font-medium text-muted-foreground">Difficulty (Font Size)</Label>
            <Slider
              id="font-size-slider"
              min={16}
              max={48}
              step={2}
              value={[fontSize]}
              onValueChange={(value) => setFontSize(value[0])}
            />
        </div>
      </CardContent>
      <CardFooter className="flex flex-col sm:flex-row justify-between items-center gap-4">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">
              <BookCopy className="mr-2 h-4 w-4" />
              AI Pronunciation Coach
            </Button>
          </DialogTrigger>
          <FeedbackTool />
        </Dialog>
        <Button onClick={toggleListening} size="lg" className="w-full sm:w-auto">
          {isListening ? (
            <>
              <MicOff className="mr-2 h-5 w-5" /> Stop Reading
            </>
          ) : (
            <>
              <Mic className="mr-2 h-5 w-5" /> {currentWordIndex >= words.length && words.length > 0 ? 'Read Again' : 'Start Reading'}
            </>
          )}
        </Button>
      </CardFooter>
      <audio ref={audioRef} />
    </Card>
  );
}
