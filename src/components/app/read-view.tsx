'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Word } from './word';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Mic, MicOff } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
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

  const showFeedback = useCallback((message: string, isError = false) => {
    toast({
        variant: isError ? "destructive" : "default",
        title: isError ? "Incorrect" : "Good job!",
        description: message,
    });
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
        showFeedback("Keep going, you're doing great!");
      }
    } else if (spokenWord && targetWord) {
      setWordStates(prev => {
        const newStates = [...prev];
        newStates[currentWordIndex] = 'incorrect';
        return newStates;
      });
      showFeedback(`You said '${spokenWord}', but the word is '${words[currentWordIndex]}'. Try again.`, true);
      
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
  }, [currentWordIndex, words, showFeedback]);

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
    recognition.interimResults = false; 
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      const last = event.results.length - 1;
      const transcript = event.results[last][0].transcript;
      processTranscript(transcript);
    };

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech') {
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
      showFeedback("Excellent! You have completed the text. Well done.");
    }
  }, [currentWordIndex, words.length, showFeedback]);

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
      <CardFooter className="flex flex-col sm:flex-row justify-end items-center gap-4">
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
    </Card>
  );
}
