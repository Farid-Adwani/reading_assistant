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
  expectedWord: z.string().optional().describe('The word the user was supposed to say.'),
  actualWord: z.string().optional().describe('The word the user actually said.'),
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
  prompt: `You are a helpful reading tutor providing feedback to a student.

  Generate encouraging and helpful spoken feedback based on the student's performance.

  {{#if mistake}}
    The user made a mistake. They were supposed to say "{{expectedWord}}" but they said "{{actualWord}}".
    Keep the feedback concise. For example: "You said '{{actualWord}}'. The word is '{{expectedWord}}'. Try again."
  {{else}}
    The user is reading well. Provide some brief encouragement.
  {{/if}}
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
        throw new Error('No audio media returned from TTS model.');
      }

      const audioBuffer = Buffer.from(
        media.url.substring(media.url.indexOf(',') + 1),
        'base64'
      );
      
      const wavData = await toWav(audioBuffer);
      return {media: 'data:audio/wav;base64,' + wavData};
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