'use server';
/**
 * @fileOverview A text recognition AI agent.
 *
 * - recognizeText - A function that handles the text recognition process.
 */
import {ai} from '@/ai/genkit';
import {
  RecognizeTextInput,
  RecognizeTextInputSchema,
  RecognizeTextOutput,
  RecognizeTextOutputSchema,
} from './recognize-text-flow-schema';

export async function recognizeText(
  input: RecognizeTextInput
): Promise<RecognizeTextOutput> {
  return recognizeTextFlow(input);
}

const recognizeTextFlow = ai.defineFlow(
  {
    name: 'recognizeTextFlow',
    inputSchema: RecognizeTextInputSchema,
    outputSchema: RecognizeTextOutputSchema,
  },
  async (input) => {
    const {text} = await ai.generate({
        model: 'googleai/gemini-pro-vision',
        prompt: [
            {text: 'Perform OCR on the following image and extract all text content.'},
            {media: {url: input.photoDataUri}},
        ],
        output: {
            schema: RecognizeTextOutputSchema
        }
    });
    return { text: text || '' };
  }
);
