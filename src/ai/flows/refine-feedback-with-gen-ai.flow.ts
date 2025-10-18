'use server';

/**
 * @fileOverview A generative AI tool that gives specific and helpful feedback during reading practice.
 *
 * - refineFeedbackWithGenAI - A function that takes the user's pronunciation and the correct text
 *   and returns refined feedback to help the user improve.
 * - RefineFeedbackWithGenAIInput - The input type for the refineFeedbackWithGenAI function.
 * - RefineFeedbackWithGenAIOutput - The return type for the refineFeedbackWithGenAI function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const RefineFeedbackWithGenAIInputSchema = z.object({
  userPronunciation: z
    .string()
    .describe('The user’s pronunciation of the word or phrase.'),
  correctText: z.string().describe('The correct text that the user is trying to pronounce.'),
});
export type RefineFeedbackWithGenAIInput = z.infer<typeof RefineFeedbackWithGenAIInputSchema>;

const RefineFeedbackWithGenAIOutputSchema = z.object({
  refinedFeedback: z
    .string()
    .describe('Specific and helpful feedback to improve pronunciation.'),
});
export type RefineFeedbackWithGenAIOutput = z.infer<typeof RefineFeedbackWithGenAIOutputSchema>;

export async function refineFeedbackWithGenAI(
  input: RefineFeedbackWithGenAIInput
): Promise<RefineFeedbackWithGenAIOutput> {
  return refineFeedbackWithGenAIFlow(input);
}

const prompt = ai.definePrompt({
  name: 'refineFeedbackWithGenAIPrompt',
  input: {schema: RefineFeedbackWithGenAIInputSchema},
  output: {schema: RefineFeedbackWithGenAIOutputSchema},
  prompt: `You are a pronunciation coach providing feedback to a language learner.

  The learner is trying to pronounce the following text correctly:
  """
  {{correctText}}
  """

  The learner pronounced it as:
  """
  {{userPronunciation}}
  """

  Provide specific and helpful feedback to the learner so they can improve their pronunciation.
  Focus on specific areas of improvement, such as specific phonemes, intonation, rhythm, and stress.
  Be encouraging and supportive. Help the user improve his reading with great pronunciation.
  Please keep feedback to a maximum of two short sentences.
  `,
});

const refineFeedbackWithGenAIFlow = ai.defineFlow(
  {
    name: 'refineFeedbackWithGenAIFlow',
    inputSchema: RefineFeedbackWithGenAIInputSchema,
    outputSchema: RefineFeedbackWithGenAIOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
