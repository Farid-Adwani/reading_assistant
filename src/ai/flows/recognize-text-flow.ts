'use server';
/**
 * @fileOverview A flow for recognizing text from an image using OCR.
 *
 * - recognizeText - A function that handles the text recognition process.
 */

import {ai} from '@/ai/genkit';
import { 
  RecognizeTextInputSchema,
  type RecognizeTextInput,
  RecognizeTextOutputSchema,
  type RecognizeTextOutput 
} from './recognize-text-flow-schema';


export async function recognizeText(input: RecognizeTextInput): Promise<RecognizeTextOutput> {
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
        model: 'gemini-1.5-flash',
        prompt: [
            {text: "You are an OCR engine. Extract the text from the following image. Respond with only the text content, without any additional formatting or commentary."},
            {media: {url: input.photoDataUri}}
        ],
        temperature: 0,
    });
    
    return { text: text };
  }
);
