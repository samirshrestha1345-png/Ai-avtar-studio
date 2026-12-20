import { ThumbnailBrief } from '@/components/ThumbnailBrief';

export default function ThumbnailsPage() {
  return (
    <>
      <h1>Thumbnails</h1>
      <p className="sub">Phase 1 creates thumbnail briefs as drafts. Image generation is not connected yet.</p>
      <div className="grid two">
        <ThumbnailBrief />
        <div className="card stack">
          <h2>Thumbnail checklist</h2>
          <ul className="clean">
            <li>Readable on a small phone screen</li>
            <li>Maximum 4 words of text</li>
            <li>High contrast between subject and background</li>
            <li>No copyrighted characters, logos or misleading claims</li>
          </ul>
        </div>
      </div>
    </>
  );
}
