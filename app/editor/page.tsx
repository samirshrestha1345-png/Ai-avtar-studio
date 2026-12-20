import { FFMPEG_STATUS } from '@/lib/video-editor-plan';

export default function EditorPage() {
  return (
    <>
      <h1>Video Editor</h1>
      <p className="sub">Planned module. Editing jobs are defined now and run in a sandboxed worker in a later phase.</p>

      <div className="grid two">
        <div className="card stack">
          <h2>Planned editing operations</h2>
          <ul className="clean">
            <li>Trim the start and end of a clip</li>
            <li>Resize to vertical 9:16 for Shorts, Reels and TikTok</li>
            <li>Add captions and background music</li>
          </ul>
        </div>

        <div className="card stack">
          <h2>FFmpeg status</h2>
          <span className={`badge ${FFMPEG_STATUS.integrated ? 'ok' : 'warn'}`}>
            {FFMPEG_STATUS.integrated ? 'Integrated' : 'Not integrated'}
          </span>
          <p className="muted">{FFMPEG_STATUS.note}</p>
          <div className="notice">
            Video uploads are not accepted in Phase 1. Process files only through the planned worker, never through shell strings.
          </div>
        </div>
      </div>
    </>
  );
}
