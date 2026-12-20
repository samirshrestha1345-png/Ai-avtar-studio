import { ContentStudio } from '@/components/ContentStudio';

export default function ContentPage() {
  return (
    <>
      <h1>AI Content Studio</h1>
      <p className="sub">Timed scripts, platform captions, SEO, thumbnails and Nepali voice-over. Uses Google Gemini when the server key is set; otherwise built-in templates.</p>
      <ContentStudio />
    </>
  );
}
