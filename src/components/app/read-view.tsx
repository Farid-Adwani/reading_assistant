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
  
  const [recognitionStatus, setRecognitionStatus] = useState<RecognitionStatus>('idle');
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [wordStates, setWordStates] = useState<('pending' | 'correct' | 'incorrect')[]>(() => Array(words.length).fill('pending'));
  const [fontSize, setFontSize] = useState(24);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastError, setLastError] = useState<string | null>(null);
  
  const recognitionRef = useRef<any>(null);
  const speechTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const accumulatedTranscriptRef = useRef('');
  const masterListeningSwitch = useRef(false);

  const startRecognition = useCallback(() => {
    if (recognitionRef.current && masterListeningSwitch.current) {
        try {
          recognitionRef.current.start();
        } catch (e) {
            // Already started
        }
    }
  }, []);

  const handleFeedback = useCallback((expected: string, actual: string) => {
    setLastError(`You said '${actual}'. The word is '${expected}'. Try again.`);
  }, []);

  const processTranscript = useCallback((transcript: string) => {
    if (currentWordIndex >= words.length || !masterListeningSwitch.current) {
      return;
    }

    setRecognitionStatus('processing');
    setLiveTranscript(accumulatedTranscriptRef.current);
    
    let tempWordStates = [...wordStates];
    let tempCurrentWordIndex = currentWordIndex;
    let madeChange = false;

    const spokenWords = transcript.split(/\s+/).filter(w => w.length > 0).map(normalizeWord);
    
    // Find the current word we are stuck on in the new transcript
    const targetWord = normalizeWord(words[tempCurrentWordIndex]);
    let startIndexInSpoken = spokenWords.indexOf(targetWord);
    
    // If we didn't find the target word, maybe the user said something else.
    // Let's mark the current word as incorrect with the first thing they said.
    if (startIndexInSpoken === -1) {
        if (spokenWords.length > 0) {
            if (tempWordStates[tempCurrentWordIndex] !== 'incorrect') {
                tempWordStates[tempCurrentWordIndex] = 'incorrect';
                madeChange = true;
                handleFeedback(words[tempCurrentWordIndex], transcript.split(/\s+/).filter(w => w.length > 0)[0]);
            }
        }
    } else {
        // We found the target word! Let's see how many words we can match from here.
        let spokenIndex = startIndexInSpoken;
        while (spokenIndex < spokenWords.length && tempCurrentWordIndex < words.length) {
            const expected = normalizeWord(words[tempCurrentWordIndex]);
            const actual = spokenWords[spokenIndex];

            if (expected === actual) {
                if (tempWordStates[tempCurrentWordIndex] !== 'correct') {
                    tempWordStates[tempCurrentWordIndex] = 'correct';
                    madeChange = true;
                }
                setLastError(null);
                tempCurrentWordIndex++;
                spokenIndex++;
            } else {
                // They got a word wrong after a correct sequence.
                if (tempWordStates[tempCurrentWordIndex] !== 'incorrect') {
                    tempWordStates[tempCurrentWordIndex] = 'incorrect';
                    madeChange = true;
                    const originalSpokenWord = transcript.split(/\s+/).filter(w => w.length > 0)[spokenIndex] || actual;
                    handleFeedback(words[tempCurrentWordIndex], originalSpokenWord);
                }
                break; // Stop processing this chunk
            }
        }
    }
    
    if (madeChange) {
      setWordStates(tempWordStates);
      setCurrentWordIndex(tempCurrentWordIndex);
    }
    
    accumulatedTranscriptRef.current = '';
    
    if (tempCurrentWordIndex < words.length && masterListeningSwitch.current) {
      setTimeout(() => {
        setRecognitionStatus('listening');
        startRecognition();
      }, 100);
    } else if (tempCurrentWordIndex >= words.length) {
       masterListeningSwitch.current = false;
       setRecognitionStatus('complete');
    }

  }, [currentWordIndex, words, wordStates, handleFeedback, startRecognition]);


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
    recognition.continuous = false; // We will manually restart it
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
      
      accumulatedTranscriptRef.current = (finalTranscriptForChunk + interimTranscript).trim();
      setLiveTranscript(accumulatedTranscriptRef.current);
      setRecognitionStatus('listening');

      // Process after a short pause of no new results
      speechTimeoutRef.current = setTimeout(() => {
        if (accumulatedTranscriptRef.current.trim().length > 0) {
          processTranscript(accumulatedTranscriptRef.current.trim());
        }
      }, 500); 
    };

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        toast({
          variant: "destructive",
          title: "Speech Recognition Error",
          description: `Error: ${event.error}. Please check your microphone.`,
        });
        masterListeningSwitch.current = false;
        setRecognitionStatus('idle');
      }
    };

    recognition.onend = () => {
        if (masterListeningSwitch.current) {
            startRecognition();
        } else {
            setRecognitionStatus('idle');
        }
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      }
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processTranscript]);
  

  useEffect(() => {
    if (currentWordIndex >= words.length) {
      const allCorrect = wordStates.every(s => s === 'correct');
      if (allCorrect) {
        masterListeningSwitch.current = false;
        setRecognitionStatus('complete');
        setLastError("Excellent! You have completed the text. Well done.");
        if(recognitionRef.current) recognitionRef.current.stop();
      }
    }
  }, [currentWordIndex, words.length, wordStates]);

  const toggleListening = () => {
    const isCurrentlyListening = masterListeningSwitch.current;

    if (isCurrentlyListening) {
      masterListeningSwitch.current = false;
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setRecognitionStatus('idle');
    } else {
       if (recognitionStatus === 'complete' || wordStates.some(state => state === 'incorrect')) {
          const firstIncorrectIndex = wordStates.findIndex(state => state === 'incorrect');
          
          let newWordStates = [...wordStates];
          let newCurrentWordIndex = currentWordIndex;

          if (firstIncorrectIndex !== -1) {
            newCurrentWordIndex = firstIncorrectIndex;
            for (let i = firstIncorrectIndex; i < newWordStates.length; i++) {
              newWordStates[i] = 'pending';
            }
          } else { // Complete and all correct
            newCurrentWordIndex = 0;
            newWordStates = Array(words.length).fill('pending');
          }
          
          setCurrentWordIndex(newCurrentWordIndex);
          setWordStates(newWordStates);
          setLastError(null);
          setLiveTranscript('');
      }

      masterListeningSwitch.current = true;
      setRecognitionStatus('listening');
      startRecognition();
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
    if (recognitionStatus === 'complete') {
      return <div className="flex items-center text-green-500"><CheckCircle className="mr-2 h-4 w-4" />Complete!</div>;
    }
    if (masterListeningSwitch.current) {
      return <div className="flex items-center text-blue-500"><Mic className="mr-2 h-4 w-4 animate-pulse" />Listening...</div>;
    }
    if (recognitionStatus === 'processing') {
      return <div className="flex items-center text-gray-500"><Loader className="mr-2 h-4 w-4 animate-spin" />Processing...</div>;
    }
    return <div className="flex items-center text-gray-500"><MicOff className="mr-2 h-4 w-4" />Not Listening</div>;
  };

  const isCompleteOrHasErrors = recognitionStatus === 'complete' || wordStates.some(s => s === 'incorrect');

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
              state={wordStates[index] === 'correct' ? 'correct' : wordStates[index] === 'incorrect' ? 'incorrect' : index === currentWordIndex ? (masterListeningSwitch.current ? 'current' : 'pending') : 'pending'}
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
          {masterListeningSwitch.current ? (
            <>
              <MicOff className="mr-2 h-5 w-5" /> Stop Reading
            </>
          ) : (
            <>
              <Mic className="mr-2 h-5 w-5" /> {isCompleteOrHasErrors ? 'Try Again' : 'Start Reading'}
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
