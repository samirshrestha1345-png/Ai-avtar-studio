/**
 * Video Editor - PLANNED FFmpeg integration (not executed in Phase 1).
 *
 * Phase 1 only defines the job shape so the UI and API can be built against
 * it. Real FFmpeg runs will happen in a later phase in a sandboxed worker.
 * FFmpeg must never be run with user-supplied shell strings; build argument
 * arrays and call it with spawn(), not exec().
 */

export interface EditJob {
  id: string;
  sourceFile: string;
  operations: Array<'trim' | 'add_captions' | 'add_music' | 'resize_vertical'>;
  status: 'planned' | 'queued' | 'running' | 'done' | 'failed';
}

/** Example of the argument array a future worker would pass to spawn('ffmpeg', args). */
export function buildVerticalResizeArgs(input: string, output: string): string[] {
  return [
    '-i', input,
    '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2',
    '-c:a', 'copy',
    output,
  ];
}

export const FFMPEG_STATUS = {
  integrated: false,
  note: 'FFmpeg is planned. It is not installed or executed in Phase 1.',
} as const;
