import { EdgeFunctionError } from '@shared/api';

import type { PickedStudyFile } from '../types';

export const MAX_STUDY_UPLOAD_BYTES = 10 * 1024 * 1024;

function inferStudyFileMimeType(
  fileName: string,
  rawMimeType?: string | null,
): string {
  const lowerName = fileName.toLowerCase();
  const cleanedMime = rawMimeType?.split(';')[0]?.trim().toLowerCase() ?? '';

  if (
    cleanedMime === 'application/pdf' ||
    cleanedMime === 'text/plain' ||
    cleanedMime === 'text/markdown'
  ) {
    return cleanedMime;
  }

  if (lowerName.endsWith('.md') || lowerName.endsWith('.markdown')) {
    return 'text/markdown';
  }
  if (lowerName.endsWith('.txt')) {
    return 'text/plain';
  }
  if (lowerName.endsWith('.pdf')) {
    return 'application/pdf';
  }

  return cleanedMime || 'application/pdf';
}

/**
 * Shared PDF / TXT / MD picker enforcing the 10 MB cap cleanly across both
 * `StudyAIScreen` and `StudyTutorModal`.
 */
export async function pickStudyDocumentFile(): Promise<PickedStudyFile | null> {
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'text/plain', 'text/markdown'],
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  if (typeof asset.size === 'number') {
    if (asset.size <= 0) {
      throw new EdgeFunctionError('Selected study file is empty.', 400, true);
    }
    if (asset.size > MAX_STUDY_UPLOAD_BYTES) {
      throw new EdgeFunctionError(
        'Study file must be 10 MB or smaller.',
        400,
        true,
      );
    }
  }

  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: inferStudyFileMimeType(asset.name, asset.mimeType),
    size: asset.size,
  };
}
