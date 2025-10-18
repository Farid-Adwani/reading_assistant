import {z} from 'zod';

/**
 * @fileOverview Zod schemas and TypeScript types for the text recognition flow.
 *
 * - RecognizeTextInputSchema, RecognizeTextInput - The input schema and type for the recognizeText function.
 * - RecognizeTextOutputSchema, RecognizeTextOutput - The output schema and type for the recognizeText function.
 */

export const RecognizeTextInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo of a document or scene with text, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type RecognizeTextInput = z.infer<typeof RecognizeTextInputSchema>;

export const RecognizeTextOutputSchema = z.object({
  text: z.string().describe('The recognized text from the image.'),
});
export type RecognizeTextOutput = z.infer<typeof RecognizeTextOutputSchema>;
