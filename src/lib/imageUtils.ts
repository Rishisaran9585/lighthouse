export async function compressDataUrlForFirestore(dataUrl: string, maxChars = 280000): Promise<string> {
  if (dataUrl.length <= maxChars && dataUrl.startsWith('data:image/jpeg')) {
    return dataUrl;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let width = img.naturalWidth || 1200;
      let height = img.naturalHeight || 900;
      const maxDim = 1280;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }

      let output = '';
      for (let pass = 0; pass < 4; pass++) {
        canvas.width = Math.max(120, width);
        canvas.height = Math.max(120, height);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        let quality = 0.84;
        output = canvas.toDataURL('image/jpeg', quality);
        while (output.length > maxChars && quality > 0.35) {
          quality -= 0.1;
          output = canvas.toDataURL('image/jpeg', quality);
        }
        if (output.length <= maxChars) {
          break;
        }
        width = Math.round(width * 0.72);
        height = Math.round(height * 0.72);
      }
      resolve(output);
    };
    img.onerror = () => reject(new Error('Unable to load image for compression'));
    img.src = dataUrl;
  });
}

export function readCompressedImageDataUrl(file: File, maxChars = 280000): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Invalid image file.'));
        return;
      }
      try {
        const compressed = await compressDataUrlForFirestore(reader.result, maxChars);
        resolve(compressed);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}
