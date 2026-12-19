/** Only plain names like "eq-bristol-1.jpg": no folders, so nothing outside the photo folder can be reached. */
export const isSafeImageName = (name: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*-\d{1,2}\.jpg$/.test(name);

/** Address the browser uses for a property photo. */
export const propertyImageUrl = (fileName: string) => `/api/property-images/${fileName}`;
