import { ContentStudio } from '@/components/ContentStudio';

export default function ContentPage() {
  return (
    <>
      <h1>AI Content Studio</h1>
      <p className="sub">Video hooks, scripts, captions and hashtags. Phase 1 uses templates; no AI API is called yet.</p>
      <ContentStudio />
    </>
  );
}
