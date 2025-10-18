'use server';
import {ai} from '@/ai/genkit';
import {googleAI} from '@genkit-ai/google-genai';
import {z} from 'zod';
import wav from 'wav';

export const SpokenFeedbackInputSchema = z.string();
export type SpokenFeedbackInput = z.infer<typeof SpokenFeedbackInputSchema>;

export const SpokenFeedbackOutputSchema = z.object({
    media: z.string(),
});
export type SpokenFeedbackOutput = z.infer<typeof SpokenFeedbackOutputSchema>;

export async function provideSpokenFeedback(
  input: SpokenFeedbackInput
): Promise<SpokenFeedbackOutput> {
  return provideSpokenFeedbackFlow(input);
}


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
  

const provideSpokenFeedbackFlow = ai.defineFlow(
    {
      name: 'provideSpokenFeedbackFlow',
      inputSchema: SpokenFeedbackInputSchema,
      outputSchema: SpokenFeedbackOutputSchema,
    },
    async (query) => {
      const { media } = await ai.generate({
        model: googleAI.model('gemini-2.5-flash-preview-tts'),
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Algenib' },
            },
          },
        },
        prompt: query,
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
