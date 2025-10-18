'use server';

/**
 * @fileOverview This file defines a Genkit flow for providing spoken feedback to the user during reading.
 *
 * It includes:
 * - provideSpokenFeedback: A function to generate spoken feedback based on the user's reading accuracy.
 * - ProvideSpokenFeedbackInput: The input type for the provideSpokenFeedback function.
 * - ProvideSpokenFeedbackOutput: The output type for the provideSpokenFeedback function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import wav from 'wav';

const ProvideSpokenFeedbackInputSchema = z.object({
  accuracy: z.number().describe('The accuracy of the user reading between 0 and 1. 1 is perfect accuracy'),
  mistake: z.string().optional().describe('The mistake the user made, if any.'),
});

export type ProvideSpokenFeedbackInput = z.infer<typeof ProvideSpokenFeedbackInputSchema>;

const ProvideSpokenFeedbackOutputSchema = z.object({
  media: z.string().describe('The audio feedback as a data URI.'),
});

export type ProvideSpokenFeedbackOutput = z.infer<typeof ProvideSpokenFeedbackOutputSchema>;

export async function provideSpokenFeedback(input: ProvideSpokenFeedbackInput): Promise<ProvideSpokenFeedbackOutput> {
  return provideSpokenFeedbackFlow(input);
}

const prompt = ai.definePrompt({
  name: 'provideSpokenFeedbackPrompt',
  input: {schema: ProvideSpokenFeedbackInputSchema},
  output: {schema: ProvideSpokenFeedbackOutputSchema},
  prompt: `You are a helpful reading tutor providing feedback to a student.

  Here's the student's performance:
  - Accuracy: {{accuracy}}
  {{#if mistake}}
  - Mistake: {{mistake}}
  {{/if}}

  Generate encouraging and helpful spoken feedback based on the student's performance. If there was a mistake, clearly and kindly explain the mistake.  If the accuracy is high (above 0.8), give praise and encouragement. The response must be concise and suitable for converting to speech.
  Response:
  `,
});

const provideSpokenFeedbackFlow = ai.defineFlow(
  {
    name: 'provideSpokenFeedbackFlow',
    inputSchema: ProvideSpokenFeedbackInputSchema,
    outputSchema: ProvideSpokenFeedbackOutputSchema,
  },
  async input => {
    const {text} = await prompt(input);

    const {media} = await ai.generate({
      model: 'googleai/gemini-2.5-flash-preview-tts',
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {voiceName: 'Algenib'},
          },
        },
      },
      prompt: text,
    });
    if (!media) {
      throw new Error('no media returned');
    }
    const audioBuffer = Buffer.from(
      media.url.substring(media.url.indexOf(',') + 1),
      'base64'
    );
    return {
      media: 'data:audio/wav;base64,' + (await toWav(audioBuffer)),
    };
  }
);

async function toWav(
  pcmData: Buffer,
  channels = 1,
  rate = 24000,
  sampleWidth = 2
): Promise<string> {
  return new Promise((resolve, reject) => {
    const writer = new wav.Writer({
      channels,
      sampleRate: rate,
      bitDepth: sampleWidth * 8,
    });

    let bufs = [] as any[];
    writer.on('error', reject);
    writer.on('data', function (d) {
      bufs.push(d);
    });
    writer.on('end', function () {
      resolve(Buffer.concat(bufs).toString('base64'));
    });

    writer.write(pcmData);
    writer.end();
  });
}

