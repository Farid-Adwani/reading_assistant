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
const encouragements = ["Great!", "Nice!", "Awesome!", "Keep it up!", "Excellent!"];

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
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  
  const recognitionRef = useRef<any>(null);
  const speechTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const accumulatedTranscriptRef = useRef('');
  const masterListeningSwitch = useRef(false);
  const isSpeakingRef = useRef(false);

  const startRecognition = useCallback(() => {
    if (recognitionRef.current && masterListeningSwitch.current && !isSpeakingRef.current) {
        try {
          recognitionRef.current.start();
        } catch (e) {
            // Already started
        }
    }
  }, []);

  const speak = useCallback((text: string, onEndCallback: () => void) => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
        isSpeakingRef.current = true;
        
        if (recognitionRef.current) {
            recognitionRef.current.stop();
        }
        
        window.speechSynthesis.cancel();
        
        setTimeout(() => {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.onend = () => {
                isSpeakingRef.current = false;
                onEndCallback();
            };
            utterance.onerror = (e) => {
                console.error("Speech synthesis error", e);
                isSpeakingRef.current = false;
                onEndCallback();
            };
            window.speechSynthesis.speak(utterance);
        }, 50); // Small delay to prevent race conditions
    } else {
        onEndCallback();
    }
  }, []);

  const handleFeedback = useCallback((expected: string, actual: string) => {
    const feedbackText = `You said '${actual}'. The word is '${expected}'. Try again.`;
    setFeedbackMessage(feedbackText);
    speak(feedbackText, () => {
        if (masterListeningSwitch.current) {
            startRecognition();
        }
    });
  }, [speak, startRecognition]);

  const processTranscript = useCallback((transcript: string) => {
    if (currentWordIndex >= words.length || !masterListeningSwitch.current) {
      return;
    }

    setRecognitionStatus('processing');
    setLiveTranscript(accumulatedTranscriptRef.current);
    
    let tempWordStates = [...wordStates];
    let tempCurrentWordIndex = currentWordIndex;
    let madeChange = false;
    let feedbackToSpeak = '';

    const spokenWordsRaw = transcript.split(/\s+/).filter(w => w.length > 0);
    const spokenWords = spokenWordsRaw.map(normalizeWord);
    
    const targetWord = normalizeWord(words[tempCurrentWordIndex]);
    let startIndexInSpoken = spokenWords.indexOf(targetWord);
    
    if (startIndexInSpoken === -1) {
        if (spokenWords.length > 0) {
            if (wordStates[tempCurrentWordIndex] === 'incorrect') {
                const feedbackText = `You said '${spokenWordsRaw[0]}'. The word is '${words[tempCurrentWordIndex]}'. Try again.`;
                setFeedbackMessage(feedbackText);
                feedbackToSpeak = feedbackText;
                accumulatedTranscriptRef.current = '';
            } else if (tempWordStates[tempCurrentWordIndex] !== 'incorrect') {
                tempWordStates[tempCurrentWordIndex] = 'incorrect';
                madeChange = true;
                const feedbackText = `You said '${spokenWordsRaw[0]}'. The word is '${words[tempCurrentWordIndex]}'. Try again.`;
                setFeedbackMessage(feedbackText);
                feedbackToSpeak = feedbackText;
            }
        }
    } else {
        let spokenIndex = startIndexInSpoken;
        while (spokenIndex < spokenWords.length && tempCurrentWordIndex < words.length) {
            const expected = normalizeWord(words[tempCurrentWordIndex]);
            const actual = spokenWords[spokenIndex];

            if (expected === actual) {
                if (tempWordStates[tempCurrentWordIndex] !== 'correct') {
                    tempWordStates[tempCurrentWordIndex] = 'correct';
                    madeChange = true;
                }
                const encouragement = encouragements[Math.floor(Math.random() * encouragements.length)];
                setFeedbackMessage(encouragement);
                feedbackToSpeak = encouragement;
                tempCurrentWordIndex++;
                spokenIndex++;
            } else {
                if (tempWordStates[tempCurrentWordIndex] !== 'incorrect') {
                    tempWordStates[tempCurrentWordIndex] = 'incorrect';
                    madeChange = true;
                    const feedbackText = `You said '${spokenWordsRaw[spokenIndex] || actual}'. The word is '${words[tempCurrentWordIndex]}'. Try again.`;
                    setFeedbackMessage(feedbackText);
                    feedbackToSpeak = feedbackText;
                }
                break;
            }
        }
    }
    
    if (madeChange) {
      setWordStates(tempWordStates);
      setCurrentWordIndex(tempCurrentWordIndex);
    }
    
    accumulatedTranscriptRef.current = '';
    
    const continueReading = () => {
        if (tempCurrentWordIndex < words.length && masterListeningSwitch.current) {
          setTimeout(() => {
            setRecognitionStatus('listening');
            startRecognition();
          }, 100);
        } else if (tempCurrentWordIndex >= words.length) {
           masterListeningSwitch.current = false;
           setRecognitionStatus('complete');
        }
    }
    
    if (feedbackToSpeak) {
        speak(feedbackToSpeak, continueReading);
    } else {
        continueReading();
    }

  }, [currentWordIndex, words, wordStates, startRecognition, speak]);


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

      speechTimeoutRef.current = setTimeout(() => {
        if (accumulatedTranscriptRef.current.trim().length > 0) {
          processTranscript(accumulatedTranscriptRef.current.trim());
        }
      }, 500); 
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'aborted' && isSpeakingRef.current) {
          // This is an expected abort when we start speaking, so ignore.
          return;
      }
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
        if (masterListeningSwitch.current && !isSpeakingRef.current) {
            startRecognition();
        } else if (!masterListeningSwitch.current) {
            setRecognitionStatus('idle');
        }
    }

    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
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
        const finalMessage = "Excellent! You have completed the text. Well done.";
        setFeedbackMessage(finalMessage);
        speak(finalMessage, () => {});
        if(recognitionRef.current) recognitionRef.current.stop();
      }
    }
  }, [currentWordIndex, words.length, wordStates, speak]);

  const toggleListening = () => {
    const isCurrentlyListening = masterListeningSwitch.current;

    if (isCurrentlyListening) {
      if(window.speechSynthesis) window.speechSynthesis.cancel();
      masterListeningSwitch.current = false;
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setRecognitionStatus('idle');
    } else {
       if (recognitionStatus === 'complete' || wordStates.some(state => state === 'incorrect')) {
          const firstIncorrectIndex = wordStates.findIndex(state => state === 'incorrect');
          
          let newCurrentWordIndex = currentWordIndex;
          let newWordStates = [...wordStates];

          if (firstIncorrectIndex !== -1) {
            newCurrentWordIndex = firstIncorrectIndex;
          } else { // Complete and all correct
            newCurrentWordIndex = 0;
            newWordStates = Array(words.length).fill('pending');
            setWordStates(newWordStates);
          }
          
          setCurrentWordIndex(newCurrentWordIndex);
          setFeedbackMessage(null);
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

  const getFeedbackVariant = () => {
    if (recognitionStatus === 'complete' || (feedbackMessage && encouragements.includes(feedbackMessage))) {
        return "success";
    }
    if (wordStates.includes('incorrect')) {
        return "destructive";
    }
    return "default";
  }

  const getFeedbackTitle = () => {
    if (recognitionStatus === 'complete') {
      return "Great job!";
    }
    if (feedbackMessage && encouragements.includes(feedbackMessage)) {
        return "Keep going!";
    }
    return "Suggestion";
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
                placeholder="Your speech will appear here in real-time..."
            />
            {feedbackMessage && (
              <Alert variant={getFeedbackVariant()} className="mt-4">
                <AlertTitle>{getFeedbackTitle()}</AlertTitle>
                <AlertDescription>
                  {feedbackMessage}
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

    