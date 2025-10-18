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
  const [liveTranscript, setLiveTranscript] = useState('');
  
  const recognitionRef = useRef<any>(null);
  const lastProcessedIndex = useRef(0);

  const showFeedback = useCallback((message: string, isError = false) => {
    toast({
        variant: isError ? "destructive" : "default",
        title: isError ? "Incorrect" : "Good job!",
        description: message,
    });
  }, [toast]);
  
  const processTranscript = useCallback((transcript: string, isFinal: boolean) => {
    setLiveTranscript(transcript);
    const spokenWords = transcript.toLowerCase().trim().split(/\s+/).filter(w => w.length > 0);
  
    if (spokenWords.length === 0 || currentWordIndex >= words.length) {
      return;
    }
  
    let tempCurrentWordIndex = currentWordIndex;
    const newStates = [...wordStates];
    let madeChange = false;
  
    // Process words from the last known good position
    for (let i = lastProcessedIndex.current; i < spokenWords.length; i++) {
      if (tempCurrentWordIndex >= words.length) break;
  
      const spokenWord = spokenWords[i];
      const targetWord = words[tempCurrentWordIndex]?.replace(/[^a-zA-Z0-9'-]/g, '').toLowerCase();
  
      if (spokenWord === targetWord) {
        newStates[tempCurrentWordIndex] = 'correct';
        lastProcessedIndex.current = i + 1;
        tempCurrentWordIndex++;
        madeChange = true;
      } else if (isFinal) { // Only mark as incorrect on final results
        newStates[tempCurrentWordIndex] = 'incorrect';
        showFeedback(`You said '${spokenWord}', but the word is '${words[tempCurrentWordIndex]}'. Try again.`, true);
        
        // Don't advance, wait for correction
        // Reset to pending after a delay for the next attempt
        setTimeout(() => {
          setWordStates(prev => {
            const resetStates = [...prev];
            if (resetStates[tempCurrentWordIndex] === 'incorrect') {
              resetStates[tempCurrentWordIndex] = 'pending';
            }
            return resetStates;
          });
        }, 1500);

        madeChange = true;
        // Stop processing this chunk on an error
        break; 
      }
    }
  
    if (madeChange) {
      setWordStates(newStates);
      setCurrentWordIndex(tempCurrentWordIndex);
    }

    if (isFinal) {
        // Reset for the next phrase
        lastProcessedIndex.current = 0;
        setLiveTranscript(''); // Clear the live transcript box for the next utterance
    }
  
  }, [currentWordIndex, words, showFeedback, wordStates]);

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
    recognition.continuous = true; // Keep listening
    recognition.interimResults = true; // Get results as they are being spoken
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }
      
      if (finalTranscript.trim()) {
        processTranscript(finalTranscript, true);
      } else if (interimTranscript.trim()) {
        processTranscript(interimTranscript, false);
      }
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
        // The service can sometimes stop. If we still want to be listening, restart it.
        if (isListening) {
            recognitionRef.current.start();
        }
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, [processTranscript, toast, isListening]); // isListening is now a dependency
  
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
      setLiveTranscript('');
      lastProcessedIndex.current = 0;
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
