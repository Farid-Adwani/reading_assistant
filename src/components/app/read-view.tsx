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

export function ReadView() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const textToRead = useMemo(() => searchParams.get('text') || "You can start reading now. Press the 'Start Reading' button.", [searchParams]);
  
  const words = useMemo(() => textToRead.trim().split(/\s+/).filter(w => w.length > 0), [textToRead]);
  
  const [isListening, setIsListening] = useState(false);
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [wordStates, setWordStates] = useState<('pending' | 'correct' | 'incorrect')[]>(() => Array(words.length).fill('pending'));
  const [fontSize, setFontSize] = useState(24);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastError, setLastError] = useState<string | null>(null);
  
  const recognitionRef = useRef<any>(null);
  const finalTranscriptTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const processTranscript = useCallback((transcript: string) => {
    setLiveTranscript(transcript);
    const spokenWords = transcript.toLowerCase().trim().split(/\s+/).filter(w => w.length > 0);
  
    if (spokenWords.length === 0 || currentWordIndex >= words.length) {
      return;
    }
  
    let tempCurrentWordIndex = currentWordIndex;
    const newStates = [...wordStates];
    let madeChange = false;

    spokenWords.forEach((spokenWord) => {
      if (tempCurrentWordIndex >= words.length) return;

      const targetWord = normalizeWord(words[tempCurrentWordIndex]);

      if (spokenWord === targetWord) {
        if (newStates[tempCurrentWordIndex] !== 'correct') {
          newStates[tempCurrentWordIndex] = 'correct';
          madeChange = true;
        }
        tempCurrentWordIndex++;
      } else {
        // Look ahead for a match
        let foundMatch = false;
        for (let i = 1; i < 5 && (tempCurrentWordIndex + i) < words.length; i++) {
          if (spokenWord === normalizeWord(words[tempCurrentWordIndex + i])) {
            // Mark skipped words as incorrect
            for (let j = 0; j < i; j++) {
              if (newStates[tempCurrentWordIndex + j] !== 'incorrect') {
                newStates[tempCurrentWordIndex + j] = 'incorrect';
                madeChange = true;
              }
            }
             const mistake = `You skipped from '${words[tempCurrentWordIndex]}' to '${words[tempCurrentWordIndex + i]}'.`;
             setLastError(mistake);
            tempCurrentWordIndex += i; // Move to the matched word
            // Now process the current match
            newStates[tempCurrentWordIndex] = 'correct';
            madeChange = true;
            tempCurrentWordIndex++;
            foundMatch = true;
            break;
          }
        }

        if (!foundMatch) {
            if (newStates[tempCurrentWordIndex] !== 'incorrect') {
                newStates[tempCurrentWordIndex] = 'incorrect';
                const mistake = `You said '${spokenWord}', but the word was '${words[tempCurrentWordIndex]}'.`;
                setLastError(mistake);
                madeChange = true;
            }
            // Move to the next word to allow continuous reading
            tempCurrentWordIndex++;
        }
      }
    });
  
    if (madeChange) {
      setWordStates(newStates);
      setCurrentWordIndex(tempCurrentWordIndex);
    }
  
  }, [currentWordIndex, words, wordStates]);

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

    let finalTranscript = '';

    recognition.onresult = (event: any) => {
       if (finalTranscriptTimeoutRef.current) {
        clearTimeout(finalTranscriptTimeoutRef.current);
      }

      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      processTranscript(finalTranscript + interimTranscript);
      
      finalTranscriptTimeoutRef.current = setTimeout(() => {
        if(interimTranscript){
            finalTranscript += interimTranscript + ' ';
            processTranscript(finalTranscript);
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
      }
    };

    recognition.onend = () => {
        if (isListening) {
            recognitionRef.current.start();
        }
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (finalTranscriptTimeoutRef.current) {
        clearTimeout(finalTranscriptTimeoutRef.current);
      }
    };
  }, [processTranscript, toast, isListening]);
  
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
       setLastError("Excellent! You have completed the text. Well done.");
    }
  }, [currentWordIndex, words.length]);

  const toggleListening = () => {
    if (currentWordIndex >= words.length && words.length > 0) {
      setCurrentWordIndex(0);
      setWordStates(Array(words.length).fill('pending'));
      setLiveTranscript('');
      setLastError(null);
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
              state={index < currentWordIndex ? wordStates[index] : (index === currentWordIndex && isListening ? 'current' : 'pending')}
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
            <div>
                <Label htmlFor="transcript-box" className="mb-2 block text-sm font-medium text-muted-foreground">What I Hear...</Label>
                <Textarea
                    id="transcript-box"
                    readOnly
                    value={liveTranscript}
                    className="bg-muted text-muted-foreground h-24 resize-none"
                    placeholder="Your speech will appear here in real-time..."
                />
            </div>
            {lastError && (
              <Alert variant={wordStates.includes('incorrect') ? "destructive" : "default"} className="mt-4">
                <AlertTitle>{wordStates.includes('incorrect') ? "Suggestion" : "Great job!"}</AlertTitle>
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
              <Mic className="mr-2 h-5 w-5" /> {currentWordIndex >= words.length && words.length > 0 ? 'Read Again' : 'Start Reading'}
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}

    