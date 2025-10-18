'use server';

import vision from '@google-cloud/vision';

export async function recognizeTextFromImage(dataUri: string): Promise<string> {
  // The user must have billing enabled on their project for this to work.
  // The user also needs to enable the Cloud Vision API on their project.
  // https://console.cloud.google.com/apis/library/vision.googleapis.com
  try {
    const client = new vision.ImageAnnotatorClient();

    // The data URI is in the format 'data:image/jpeg;base64,<data>'.
    // We need to extract the base64 part.
    const imageString = dataUri.split(',')[1];
    if (!imageString) {
      throw new Error('Invalid data URI for image.');
    }

    const request = {
      image: {
        content: imageString,
      },
    };

    const [result] = await client.textDetection(request);
    const detections = result.textAnnotations;
    
    if (detections && detections.length > 0 && detections[0].description) {
      return detections[0].description;
    } else {
      return '';
    }
  } catch (error) {
    console.error('GOOGLE_CLOUD_VISION_ERROR', error);
    // You might want to throw a more specific error or handle it differently
    throw new Error('Failed to recognize text using Google Cloud Vision API.');
  }
}
