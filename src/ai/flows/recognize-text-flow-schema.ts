import {z} from 'zod';

/**
 * @fileOverview Schemas and types for the text recognition flow.
 *
 * - RecognizeTextInput - The input type for the recognizeText function.
 * - RecognizeTextOutput - The return type for the recognizeText function.
 */

export const RecognizeTextInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo containing text, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type RecognizeTextInput = z.infer<typeof RecognizeTextInputSchema>;

export const RecognizeTextOutputSchema = z.object({
  text: z.string().describe('The recognized text from the image.'),
});
export type RecognizeTextOutput = z.infer<typeof RecognizeTextOutputSchema>;
