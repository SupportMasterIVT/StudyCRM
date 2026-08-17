import toast from 'react-hot-toast';

// Cloudinary serves files inline by default (so PDFs/images preview in-browser). Inserting
// the fl_attachment flag right after '/upload/' makes Cloudinary itself respond with
// Content-Disposition: attachment, forcing a real download — this works even though the
// file is cross-origin, unlike the HTML `download` attribute (which browsers ignore for
// cross-origin URLs).
export function downloadUrl(doc) {
  return doc.fileUrl.replace('/upload/', '/upload/fl_attachment/');
}

// Fetches the file into a blob and opens it in a new tab from a blob: URL (same-origin to
// our page, unlike the Cloudinary URL) so we can reliably call print() once it loads —
// triggers the browser's native PDF/image viewer print dialog.
export async function printDocument(doc) {
  try {
    const response = await fetch(doc.fileUrl);
    if (!response.ok) throw new Error('Could not fetch file');
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const win = window.open(blobUrl, '_blank');
    if (!win) {
      toast.error('Pop-up blocked — allow pop-ups to print');
      return;
    }
    win.addEventListener('load', () => win.print());
  } catch {
    toast.error('Could not open document for printing');
  }
}
