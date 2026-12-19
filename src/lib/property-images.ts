/** Plain names like "eq-bristol-1.jpg" only, so no path can escape the photo folder. */
export const isSafeImageName = (name: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*-\d{1,2}\.jpg$/.test(name);

export const propertyImageUrl = (fileName: string) => `/api/property-images/${fileName}`;
