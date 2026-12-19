import type { JobStatus } from '../lib/types';
import { bucketLabel, jobBucket } from '../lib/jobGroups';

export function JobStatusPill({ status }: { status: JobStatus }) {
  const tone = jobBucket(status);
  const toneClass =
    tone === 'completed'
      ? 'bg-[#e7f8ee] text-[#159947]'
      : tone === 'failed'
        ? 'bg-[#fdecef] text-[#e11d48]'
        : 'bg-[#efeaff] text-[#5b46f5]';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${toneClass}`} title={status.replace(/_/g, ' ')}>
      {bucketLabel(status)}
    </span>
  );
}
