'use server';

import {ImageAnnotatorClient} from '@google-cloud/vision';

export async function recognizeText(
  imageDataUri: string
): Promise<{text?: string | null; error?: string}> {
  try {
    const client = new ImageAnnotatorClient();

    // Remove 'data:image/jpeg;base64,' or similar prefix
    const base64ImageData = imageDataUri.substring(
      imageDataUri.indexOf(',') + 1
    );

    const request = {
      image: {
        content: base64ImageData,
      },
      features: [{type: 'TEXT_DETECTION'}],
    };

    const [result] = await client.textDetection(request);
    const detections = result.textAnnotations;

    if (!detections || detections.length === 0 || !detections[0].description) {
      return {error: 'No text found in the image.'};
    }

    // The first annotation is the full text
    const fullText = detections[0].description;
    return {text: fullText};
  } catch (err: any) {
    console.error('Google Cloud Vision API Error:', err);
    // Forward a user-friendly error message
    return {
      error:
        `Failed to call Vision API: ${err.message}` ||
        'An unexpected error occurred during text recognition.',
    };
  }
}
