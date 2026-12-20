import { DraftQueue } from '@/components/DraftQueue';
import { listDrafts } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function DraftsPage() {
  const drafts = await listDrafts();
  return (
    <>
      <h1>Drafts &amp; Approval</h1>
      <p className="sub">
        Flow: Draft → Submit → Human approves (with a name) → Publish gate. Nothing goes live without approval.
      </p>
      <DraftQueue initial={drafts} />
    </>
  );
}
