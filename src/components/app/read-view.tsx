'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Word } from './word';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Mic, MicOff, Loader, CheckCircle } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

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

const normalizeWord = (word: string) => word.replace(/[^a-zA-Z0-9'-]/g, '').toLowerCase();

type RecognitionStatus = 'idle' | 'listening' | 'processing' | 'complete';

export function ReadView() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const textToRead = useMemo(() => searchParams.get('text') || "You can start reading now. Press the 'Start Reading' button.", [searchParams]);
  
  const words = useMemo(() => textToRead.trim().split(/\s+/).filter(w => w.length > 0), [textToRead]);
  
  const [isListening, setIsListening] = useState(false);
  const [recognitionStatus, setRecognitionStatus] = useState<RecognitionStatus>('idle');
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [wordStates, setWordStates] = useState<('pending' | 'correct' | 'incorrect')[]>(() => Array(words.length).fill('pending'));
  const [fontSize, setFontSize] = useState(24);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastError, setLastError] = useState<string | null>(null);
  
  const recognitionRef = useRef<any>(null);
  const speechTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const accumulatedTranscriptRef = useRef('');

  const processTranscript = useCallback((transcript: string) => {
    const spokenWords = transcript.split(/\s+/).filter(w => w.length > 0);
    if (spokenWords.length === 0 || currentWordIndex >= words.length) {
      return;
    }

    setRecognitionStatus('processing');
    setLiveTranscript(accumulatedTranscriptRef.current);

    let tempCurrentWordIndex = currentWordIndex;
    const newStates = [...wordStates];
    let madeChange = false;
    let anyIncorrect = false;

    spokenWords.forEach(spokenWord => {
      if (tempCurrentWordIndex >= words.length) return;

      const normalizedSpoken = normalizeWord(spokenWord);
      const targetWord = normalizeWord(words[tempCurrentWordIndex]);

      if (normalizedSpoken === targetWord) {
        if (newStates[tempCurrentWordIndex] !== 'correct') {
          newStates[tempCurrentWordIndex] = 'correct';
          madeChange = true;
        }
        tempCurrentWordIndex++;
        setLastError(null);
      } else {
        if (newStates[tempCurrentWordIndex] !== 'incorrect') {
          newStates[tempCurrentWordIndex] = 'incorrect';
          madeChange = true;
          anyIncorrect = true;
        }
      }
    });

    if (anyIncorrect) {
      setLastError(`Hmm, something wasn't quite right. Let's try again from the highlighted word.`);
    }

    if (madeChange) {
      setWordStates(newStates);
      setCurrentWordIndex(tempCurrentWordIndex);
    }
    
    // After processing, clear the accumulated transcript for the next phrase
    accumulatedTranscriptRef.current = '';
    // Go back to listening if not complete
    if (tempCurrentWordIndex < words.length && isListening) {
      setTimeout(() => setRecognitionStatus('listening'), 100);
    }

  }, [currentWordIndex, words, wordStates, isListening]);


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
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current);
      }

      let interimTranscript = '';
      let finalTranscriptForChunk = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscriptForChunk += event.results[i][0].transcript + ' ';
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }
      
      const currentSpeech = finalTranscriptForChunk + interimTranscript;
      accumulatedTranscriptRef.current = currentSpeech;
      setLiveTranscript(currentSpeech);
      setRecognitionStatus('listening');

      speechTimeoutRef.current = setTimeout(() => {
        if (accumulatedTranscriptRef.current.trim().length > 0) {
          processTranscript(accumulatedTranscriptRef.current.trim());
        }
      }, 3000);
    };

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech') {
        toast({
          variant: "destructive",
          title: "Speech Recognition Error",
          description: `Error: ${event.error}. Please check your microphone.`,
        });
        setIsListening(false);
        setRecognitionStatus('idle');
      }
    };

    recognition.onend = () => {
        if (isListening) {
            recognitionRef.current.start();
        } else {
            setRecognitionStatus('idle');
        }
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current);
      }
    };
  }, [processTranscript, toast, isListening]);
  
  useEffect(() => {
    if (isListening) {
      recognitionRef.current?.start();
      setRecognitionStatus('listening');
    } else {
      recognitionRef.current?.stop();
      setRecognitionStatus('idle');
    }
  }, [isListening]);

  useEffect(() => {
    if (currentWordIndex > 0 && currentWordIndex === words.length) {
      setIsListening(false);
      setRecognitionStatus('complete');
      setLastError("Excellent! You have completed the text. Well done.");
    }
  }, [currentWordIndex, words.length]);

  const toggleListening = () => {
    if (recognitionStatus === 'complete' || (currentWordIndex >= words.length && words.length > 0)) {
      // Reset for another go
      setCurrentWordIndex(0);
      setWordStates(Array(words.length).fill('pending'));
      setLiveTranscript('');
      setLastError(null);
      accumulatedTranscriptRef.current = '';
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
  
  const getStatusIndicator = () => {
    switch (recognitionStatus) {
      case 'listening':
        return <div className="flex items-center text-blue-500"><Mic className="mr-2 h-4 w-4 animate-pulse" />Listening...</div>;
      case 'processing':
        return <div className="flex items-center text-gray-500"><Loader className="mr-2 h-4 w-4 animate-spin" />Processing...</div>;
      case 'complete':
        return <div className="flex items-center text-green-500"><CheckCircle className="mr-2 h-4 w-4" />Complete!</div>;
      case 'idle':
      default:
        return <div className="flex items-center text-gray-500"><MicOff className="mr-2 h-4 w-4" />Not Listening</div>;
    }
  };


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
              state={index < currentWordIndex ? wordStates[index] : (index === currentWordIndex && recognitionStatus === 'listening' ? 'current' : 'pending')}
            />
          ))}
        </div>

        <div className="mt-6 pt-6 border-t space-y-4">
            <div>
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
            <div className="flex justify-between items-center">
              <Label htmlFor="transcript-box" className="text-sm font-medium text-muted-foreground">What I Hear...</Label>
              <div className="text-sm font-medium">{getStatusIndicator()}</div>
            </div>
            <Textarea
                id="transcript-box"
                readOnly
                value={liveTranscript}
                className="bg-muted text-muted-foreground h-24 resize-none"
                placeholder="Your speech will appear here in real-time..."
            />
            {lastError && (
              <Alert variant={recognitionStatus === 'complete' ? "default" : "destructive"} className="mt-4">
                <AlertTitle>{recognitionStatus === 'complete' ? "Great job!" : "Suggestion"}</AlertTitle>
                <AlertDescription>
                  {lastError}
                </AlertDescription>
              </Alert>
            )}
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
              <Mic className="mr-2 h-5 w-5" /> {recognitionStatus === 'complete' ? 'Read Again' : 'Start Reading'}
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}

    