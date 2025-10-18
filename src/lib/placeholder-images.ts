import data from './placeholder-images.json';

export type ImagePlaceholder = {
  id: string;
  description: string;
  imageUrl: string;
  imageHint: string;
};

const imageMap: { [id: string]: ImagePlaceholder } = {};
data.placeholderImages.forEach((img) => {
    imageMap[img.id] = img;
});

export const placeholderImages = imageMap;
