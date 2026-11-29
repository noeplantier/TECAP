import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { MAX_PROFILE_PHOTO_BYTES } from '../services/photos';

export type PickedPhoto =
  | { status: 'picked'; uri: string; mimeType?: string | null }
  | { status: 'cancelled' }
  | { status: 'refused'; message: string };

/** Opens the photo library and returns the chosen image, or an honest reason why not. */
export async function pickPhoto(): Promise<PickedPhoto> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted)
      return {
        status: 'refused',
        message: 'Autorise l’accès à ta photothèque pour choisir une photo.',
      };
  }
  const selection = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true,
    aspect: [4, 5],
    quality: 0.9,
    selectionLimit: 1,
  });
  if (selection.canceled) return { status: 'cancelled' };
  const asset = selection.assets[0];
  if (!asset?.uri)
    return {
      status: 'refused',
      message: 'Cette image n’a pas pu être ouverte. Choisis-en une autre.',
    };
  if (asset.fileSize && asset.fileSize > MAX_PROFILE_PHOTO_BYTES)
    return { status: 'refused', message: 'Choisis une image de moins de 8 Mo.' };
  return { status: 'picked', uri: asset.uri, mimeType: asset.mimeType };
}
