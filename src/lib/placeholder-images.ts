export type ImagePlaceholder = {
  id: string;
  description: string;
  imageUrl: string;
  imageHint: string;
};

const imageMap: { [id: string]: ImagePlaceholder } = {};

export const placeholderImages = imageMap;
