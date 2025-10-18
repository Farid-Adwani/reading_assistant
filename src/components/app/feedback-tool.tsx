'use client';

import { useState } from 'react';
import { refineFeedbackWithGenAI } from '@/ai/flows/refine-feedback-with-gen-ai.flow';
import { Button } from '@/components/ui/button';
import { DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';

export function FeedbackTool() {
  const [phrase, setPhrase] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [feedback, setFeedback] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async () => {
    if (!phrase || !pronunciation) {
      toast({
        variant: "destructive",
        title: "Missing Information",
        description: "Please fill in both the correct text and your pronunciation.",
      });
      return;
    }
    setIsLoading(true);
    setFeedback('');
    try {
      const result = await refineFeedbackWithGenAI({
        correctText: phrase,
        userPronunciation: pronunciation,
      });
      setFeedback(result.refinedFeedback);
    } catch (e) {
      console.error(e);
      toast({
        variant: "destructive",
        title: "AI Error",
        description: "Failed to get feedback from AI. Please try again.",
      });
    }
    setIsLoading(false);
  };

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>AI Pronunciation Coach</DialogTitle>
        <DialogDescription>
          Get specific feedback on your pronunciation for a word or phrase.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4">
        <div className="space-y-2">
          <Label htmlFor="phrase">
            Correct Text
          </Label>
          <Textarea
            id="phrase"
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            placeholder="e.g., 'The quick brown fox'"
            rows={2}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pronunciation">
            Your Pronunciation (as text)
          </Label>
          <Textarea
            id="pronunciation"
            value={pronunciation}
            onChange={(e) => setPronunciation(e.target.value)}
            placeholder="e.g., 'Da qwick bown fox'"
            rows={2}
          />
        </div>
      </div>
      {feedback && (
        <Alert>
          <AlertTitle>AI Feedback</AlertTitle>
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <Button onClick={handleSubmit} disabled={isLoading} className="w-full">
          {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Get Feedback
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
