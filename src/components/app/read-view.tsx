'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Word } from './word';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Mic, MicOff, Loader, CheckCircle, Volume2 } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { provideSpokenFeedback } from '@/ai/flows/provide-spoken-feedback-flow';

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
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isSpeakingFeedback, setIsSpeakingFeedback] = useState(false);
  const masterListeningSwitch = useRef(false);

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
        recognitionRef.current.stop();
    }
  }, []);

  const startRecognition = useCallback(() => {
    if (recognitionRef.current && masterListeningSwitch.current) {
        recognitionRef.current.start();
    }
  }, []);

  const handleFeedback = useCallback(async (expected: string, actual: string) => {
    setLastError(`You said '${actual}'. The word is '${expected}'. Try again.`);
    setIsSpeakingFeedback(true);
    stopRecognition(); // Pause recognition
    try {
      const { media } = await provideSpokenFeedback({ 
        accuracy: 0, 
        mistake: 'Incorrect word',
        expectedWord: expected,
        actualWord: actual,
      });
      if (audioRef.current && media) {
        audioRef.current.src = media;
        audioRef.current.play();
      } else {
        // If audio fails, manually restart recognition
        startRecognition();
        setIsSpeakingFeedback(false);
      }
    } catch (error) {
      console.error("Error getting audio feedback:", error);
      toast({
        variant: "destructive",
        title: "Could not get audio feedback",
        description: "There was an issue with the AI feedback service.",
      });
      startRecognition(); // Restart recognition on error
      setIsSpeakingFeedback(false);
    }
  }, [toast, stopRecognition, startRecognition]);


  const processTranscript = useCallback((transcript: string) => {
    const spokenWords = transcript.split(/\s+/).filter(w => w.length > 0);
    if (spokenWords.length === 0 || currentWordIndex >= words.length) {
      return;
    }

    setRecognitionStatus('processing');
    setLiveTranscript(accumulatedTranscriptRef.current);

    let tempCurrentWordIndex = currentWordIndex;
    let tempWordStates = [...wordStates];
    let madeChange = false;
    
    const targetWord = normalizeWord(words[tempCurrentWordIndex]);
    const startIndexInSpoken = spokenWords.findIndex(sw => normalizeWord(sw) === targetWord);

    if (startIndexInSpoken !== -1) { 
      // Found the word we were stuck on, let's process from there
      let spokenIndex = startIndexInSpoken;
      while (spokenIndex < spokenWords.length && tempCurrentWordIndex < words.length) {
          const expected = normalizeWord(words[tempCurrentWordIndex]);
          const actual = normalizeWord(spokenWords[spokenIndex]);

          if (expected === actual) {
              if (tempWordStates[tempCurrentWordIndex] !== 'correct') {
                  tempWordStates[tempCurrentWordIndex] = 'correct';
                  madeChange = true;
              }
              setLastError(null);
              tempCurrentWordIndex++;
              spokenIndex++;
          } else {
              if (tempWordStates[tempCurrentWordIndex] !== 'incorrect') {
                  tempWordStates[tempCurrentWordIndex] = 'incorrect';
                  madeChange = true;
                  handleFeedback(words[tempCurrentWordIndex], spokenWords[spokenIndex]);
              }
              break; 
          }
      }
    } else { 
      // User did not say the current expected word
      if (tempWordStates[tempCurrentWordIndex] !== 'incorrect') {
        const firstSpoken = spokenWords[0] || '...';
        tempWordStates[tempCurrentWordIndex] = 'incorrect';
        madeChange = true;
        handleFeedback(words[tempCurrentWordIndex], firstSpoken);
      }
    }

    if (madeChange) {
      setWordStates(tempWordStates);
      setCurrentWordIndex(tempCurrentWordIndex);
    }
    
    accumulatedTranscriptRef.current = '';
    
    if (tempCurrentWordIndex < words.length && masterListeningSwitch.current && !isSpeakingFeedback) {
      setTimeout(() => setRecognitionStatus('listening'), 100);
    }

  }, [currentWordIndex, words, wordStates, handleFeedback, isSpeakingFeedback]);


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
      if (isSpeakingFeedback) return;

      let interimTranscript = '';
      let finalTranscriptForChunk = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscriptForChunk += event.results[i][0].transcript + ' ';
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }
      
      const currentSpeech = finalTranscriptForChunk.trim() + (interimTranscript ? ' ' + interimTranscript.trim() : '');
      accumulatedTranscriptRef.current = currentSpeech.trim();
      setLiveTranscript(currentSpeech.trim());
      setRecognitionStatus('listening');

      speechTimeoutRef.current = setTimeout(() => {
        if (accumulatedTranscriptRef.current.trim().length > 0) {
          processTranscript(accumulatedTranscriptRef.current.trim());
        }
      }, 500); 
    };

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech') {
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
        if (masterListeningSwitch.current && !isSpeakingFeedback) {
            startRecognition();
        } else {
            setRecognitionStatus('idle');
        }
    }

    return () => {
      stopRecognition();
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  
  useEffect(() => {
    if (masterListeningSwitch.current) {
      startRecognition();
      setRecognitionStatus('listening');
    } else {
      stopRecognition();
      setRecognitionStatus('idle');
    }
  }, [masterListeningSwitch.current, startRecognition, stopRecognition]);

  useEffect(() => {
    if (currentWordIndex > 0 && currentWordIndex === words.length) {
      masterListeningSwitch.current = false;
      setRecognitionStatus('complete');
      setLastError("Excellent! You have completed the text. Well done.");
    }
  }, [currentWordIndex, words.length]);

  const toggleListening = () => {
    if (recognitionStatus === 'complete' || (currentWordIndex >= words.length && words.length > 0)) {
      setCurrentWordIndex(0);
      setWordStates(Array(words.length).fill('pending'));
      setLiveTranscript('');
      setLastError(null);
      accumulatedTranscriptRef.current = '';
      masterListeningSwitch.current = true;
    } else {
      masterListeningSwitch.current = !masterListeningSwitch.current;
    }
    // Force a re-render to update button text/state
    setRecognitionStatus(masterListeningSwitch.current ? 'listening' : 'idle');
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
    const isListening = masterListeningSwitch.current && !isSpeakingFeedback;

    if (recognitionStatus === 'complete') {
      return <div className="flex items-center text-green-500"><CheckCircle className="mr-2 h-4 w-4" />Complete!</div>;
    }
    if (isListening) {
      return <div className="flex items-center text-blue-500"><Mic className="mr-2 h-4 w-4 animate-pulse" />Listening...</div>;
    }
    if (recognitionStatus === 'processing' || isSpeakingFeedback) {
      return <div className="flex items-center text-gray-500"><Loader className="mr-2 h-4 w-4 animate-spin" />Processing...</div>;
    }
    return <div className="flex items-center text-gray-500"><MicOff className="mr-2 h-4 w-4" />Not Listening</div>;
  };

  const handleAudioEnd = () => {
    setIsSpeakingFeedback(false);
    startRecognition();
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
              state={index < currentWordIndex ? wordStates[index] : (index === currentWordIndex ? (masterListeningSwitch.current ? 'current' : 'pending') : 'pending')}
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
                {isSpeakingFeedback && <Volume2 className="h-4 w-4 absolute top-4 right-4 animate-pulse" />}
                <AlertTitle>{recognitionStatus === 'complete' ? "Great job!" : "Suggestion"}</AlertTitle>
                <AlertDescription>
                  {lastError}
                </AlertDescription>
              </Alert>
            )}
        </div>
        <audio ref={audioRef} onEnded={handleAudioEnd} className="hidden" />
      </CardContent>
      <CardFooter className="flex flex-col sm:flex-row justify-end items-center gap-4">
        <Button onClick={toggleListening} size="lg" className="w-full sm:w-auto" disabled={isSpeakingFeedback}>
          {masterListeningSwitch.current ? (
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
