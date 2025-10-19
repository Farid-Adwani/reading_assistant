'use server';

import {
  TextractClient,
  DetectDocumentTextCommand,
} from '@aws-sdk/client-textract';

export async function recognizeText(
  imageDataUri: string
): Promise<{text?: string | null; error?: string}> {
  if (
    !process.env.AWS_ACCESS_KEY_ID ||
    !process.env.AWS_SECRET_ACCESS_KEY ||
    !process.env.AWS_REGION
  ) {
    const errorMsg =
      'AWS credentials or region are not configured. Please add AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_REGION to your .env file.';
    console.error(errorMsg);
    return {error: errorMsg};
  }

  try {
    const client = new TextractClient({
      region: process.env.AWS_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    });

    // Remove 'data:image/jpeg;base64,' or similar prefix and convert to buffer
    const base64ImageData = imageDataUri.substring(
      imageDataUri.indexOf(',') + 1
    );
    const imageBuffer = Buffer.from(base64ImageData, 'base64');

    const command = new DetectDocumentTextCommand({
      Document: {
        Bytes: imageBuffer,
      },
    });

    const result = await client.send(command);
    const blocks = result.Blocks;

    if (!blocks) {
      return {error: 'No text found in the image.'};
    }

    // Filter for LINE blocks and join their text
    const lines = blocks
      .filter((block) => block.BlockType === 'LINE' && block.Text)
      .map((block) => block.Text);

    const fullText = lines.join(' ');
    
    if (!fullText) {
      return {error: 'No text could be extracted.'}
    }

    return {text: fullText};
  } catch (err: any) {
    console.error('AWS Textract API Error:', err);
    
    // Provide a more helpful error message for common issues
    if (err.message && err.message.includes('getaddrinfo ENOTFOUND')) {
        return {
            error: `Could not connect to AWS Textract. This often means the service is not available in your configured region ('${process.env.AWS_REGION}'). Please try a different region, such as 'us-east-1'.`
        }
    }

    return {
      error:
        `Failed to call AWS Textract: ${err.message}` ||
        'An unexpected error occurred during text recognition.',
    };
  }
}
