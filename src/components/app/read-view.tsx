'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Word } from './word';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Mic, MicOff, Loader, CheckCircle, Volume2, AlertCircle } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { provideSpokenFeedback } from '@/ai/flows/provide-spoken-feedback-flow';

const getSpeechRecognition = () => {
  if (typeof window !== 'undefined') {
    return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  }
  return null;
}

const normalizeWord = (word: string) => word.replace(/[^a-zA-Z0-9'-]/g, '').toLowerCase();

type RecognitionStatus = 'idle' | 'listening' | 'processing' | 'complete';
const encouragements = ["Great!", "Nice!", "Awesome!", "Keep it up!", "Excellent!"];

interface Feedback {
    type: 'encouragement' | 'correction' | 'completion';
    message: string;
    spokenWord?: string;
    correctWord?: string;
  }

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
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  
  const recognitionRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const masterListeningSwitch = useRef(false);

  const startRecognition = useCallback(() => {
    if (recognitionRef.current && masterListeningSwitch.current && audioRef.current?.paused) {
      try {
        recognitionRef.current.start();
        setRecognitionStatus('listening');
      } catch (e) {
        // Already started
      }
    }
  }, []);
  
  const playAudioFeedback = useCallback(async (text: string, onEndCallback: () => void) => {
    if (recognitionRef.current) {
        recognitionRef.current.stop();
    }

    try {
        setRecognitionStatus('processing');
        const { media } = await provideSpokenFeedback(text);
        if (audioRef.current) {
            audioRef.current.src = media;
            audioRef.current.onended = () => {
                onEndCallback();
            };
            audioRef.current.play();
        } else {
            onEndCallback();
        }
    } catch (error) {
        console.error("Error with audio feedback:", error);
        // Fallback to browser speech synthesis if AI feedback fails
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.onend = onEndCallback;
        window.speechSynthesis.speak(utterance);
    }
  }, []);

  const processTranscript = useCallback((transcript: string) => {
    if (currentWordIndex >= words.length || !masterListeningSwitch.current) {
      return;
    }
  
    setRecognitionStatus('processing');
    setLiveTranscript(transcript);
  
    const spokenWords = transcript.split(/\s+/).filter(w => w.length > 0).map(normalizeWord);
    if (spokenWords.length === 0) {
      startRecognition();
      return;
    }
  
    let tempWordStates = [...wordStates];
    let tempCurrentWordIndex = currentWordIndex;
    let madeChange = false;
    let feedbackToSpeak: string | null = null;
  
    const expectedWord = normalizeWord(words[tempCurrentWordIndex]);
    const lastSpokenWord = spokenWords[spokenWords.length - 1];
  
    if (lastSpokenWord === expectedWord) {
      if (tempWordStates[tempCurrentWordIndex] !== 'correct') {
        tempWordStates[tempCurrentWordIndex] = 'correct';
        madeChange = true;
      }
      tempCurrentWordIndex++;
      const encouragement = encouragements[Math.floor(Math.random() * encouragements.length)];
      setFeedback({ type: 'encouragement', message: encouragement });
    } else {
      if (tempWordStates[tempCurrentWordIndex] !== 'incorrect') {
        tempWordStates[tempCurrentWordIndex] = 'incorrect';
        madeChange = true;
      }
      const spokenWord = transcript.split(' ').pop() || '';
      feedbackToSpeak = `You said '${spokenWord}'. The correct word is '${words[tempCurrentWordIndex]}'. Let's try that word again.`;
      setFeedback({
        type: 'correction',
        message: "Here's a suggestion:",
        spokenWord: spokenWord,
        correctWord: words[tempCurrentWordIndex],
      });
    }
  
    if (madeChange) {
      setWordStates(tempWordStates);
      setCurrentWordIndex(tempCurrentWordIndex);
    }
  
    const continueReading = () => {
      if (tempCurrentWordIndex < words.length && masterListeningSwitch.current) {
        startRecognition();
      } else if (tempCurrentWordIndex >= words.length) {
        masterListeningSwitch.current = false;
        setRecognitionStatus('complete');
        const finalMessage = "Excellent! You have completed the text. Well done.";
        setFeedback({ type: 'completion', message: finalMessage });
        playAudioFeedback(finalMessage, () => {});
      }
    };
  
    if (feedbackToSpeak) {
      playAudioFeedback(feedbackToSpeak, continueReading);
    } else {
      continueReading();
    }
  }, [currentWordIndex, words, wordStates, startRecognition, playAudioFeedback]);
  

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
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      const transcript = event.results[event.results.length - 1][0].transcript.trim();
      if(transcript) {
          processTranscript(transcript);
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'aborted') {
          return;
      }
      if (event.error === 'no-speech' && masterListeningSwitch.current) {
        startRecognition();
        return;
      }
      toast({
        variant: "destructive",
        title: "Speech Recognition Error",
        description: `Error: ${event.error}. Please check your microphone.`,
      });
      masterListeningSwitch.current = false;
      setRecognitionStatus('idle');
    };

    recognition.onend = () => {
        if (masterListeningSwitch.current && audioRef.current?.paused) {
            startRecognition();
        } else if (!masterListeningSwitch.current) {
            setRecognitionStatus('idle');
        }
    }

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processTranscript, startRecognition]);

  const toggleListening = () => {
    const isCurrentlyListening = masterListeningSwitch.current;

    if (isCurrentlyListening) {
      masterListeningSwitch.current = false;
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (audioRef.current) {
          audioRef.current.pause();
      }
      setRecognitionStatus('idle');
    } else {
      let newCurrentWordIndex = currentWordIndex;
      if (recognitionStatus === 'complete' || wordStates.some(state => state === 'incorrect')) {
          const firstIncorrectIndex = wordStates.findIndex(state => state === 'incorrect');
          
          if (firstIncorrectIndex !== -1) {
            newCurrentWordIndex = firstIncorrectIndex;
            const newWordStates = [...wordStates];
            newWordStates[firstIncorrectIndex] = 'pending';
            setWordStates(newWordStates);
          } else { // Complete and all correct
            newCurrentWordIndex = 0;
            setWordStates(Array(words.length).fill('pending'));
          }
      }
      
      setCurrentWordIndex(newCurrentWordIndex);
      setFeedback(null);
      setLiveTranscript('');
      masterListeningSwitch.current = true;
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
        if(audioRef.current && !audioRef.current.paused) {
            return <div className="flex items-center text-purple-500"><Volume2 className="mr-2 h-4 w-4" />Providing Feedback...</div>;
        }
        return <div className="flex items-center text-blue-500"><Mic className="mr-2 h-4 w-4 animate-pulse" />Listening...</div>;
    }
    if (recognitionStatus === 'processing') {
      return <div className="flex items-center text-gray-500"><Loader className="mr-2 h-4 w-4 animate-spin" />Processing...</div>;
    }
    return <div className="flex items-center text-gray-500"><MicOff className="mr-2 h-4 w-4" />Not Listening</div>;
  };

  const isCompleteOrHasErrors = recognitionStatus === 'complete' || wordStates.some(s => s === 'incorrect');

  const getFeedbackVariant = () => {
    if (!feedback) return "default";
    switch(feedback.type) {
      case 'completion':
      case 'encouragement':
        return "success";
      case 'correction':
        return "destructive";
      default:
        return "default";
    }
  }

  const getFeedbackTitle = () => {
    if (!feedback) return null;
    switch(feedback.type) {
      case 'completion':
        return "Great job!";
      case 'encouragement':
        return "Keep going!";
      case 'correction':
        return "Suggestion";
      default:
        return "Suggestion";
    }
  }

  return (
    <Card className="w-full max-w-4xl shadow-lg">
      <audio ref={audioRef} className="hidden" />
      <CardHeader>
        <CardTitle>Reading Practice</CardTitle>
        <CardDescription>Read the text below. The app will follow along.</CardDescription>
      </CardHeader>
      <CardContent>
        <div 
          className="p-6 border rounded-lg bg-white dark:bg-slate-900 transition-all" 
          style={{ fontSize: `${fontSize}px`, lineHeight: 3 }}
        >
          <p className="flex flex-wrap">
            {words.map((word, index) => (
              <Word
                key={index}
                word={word}
                state={wordStates[index] === 'correct' ? 'correct' : wordStates[index] === 'incorrect' ? 'incorrect' : index === currentWordIndex ? (masterListeningSwitch.current ? 'current' : 'pending') : 'pending'}
              />
            ))}
          </p>
        </div>

        <div className="mt-6 pt-6 border-t space-y-4">
            <div>
              <Label htmlFor="font-size-slider" className="mb-2 block text-sm font-medium text-muted-foreground">Font Size</Label>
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
                placeholder="Your speech will appear here..."
            />
            {feedback && (
              <Alert variant={getFeedbackVariant()} className="mt-4">
                 {feedback.type === 'correction' ? <AlertCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                <AlertTitle>{getFeedbackTitle()}</AlertTitle>
                <AlertDescription>
                  {feedback.type === 'correction' ? (
                     <div className="space-y-1">
                        <p>
                            You said: <strong className="font-semibold text-destructive/90">{feedback.spokenWord}</strong>
                        </p>
                        <p>
                            The correct word is: <strong className="font-semibold text-green-600 dark:text-green-500">{feedback.correctWord}</strong>
                        </p>
                     </div>
                  ) : (
                    feedback.message
                  )}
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
